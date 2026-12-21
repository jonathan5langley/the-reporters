#!/usr/bin/env python3
"""Offline evidence staging for Accountability; never scores or publishes cases."""
import argparse
from collections import Counter
from datetime import date
from pathlib import Path
import json
import re
import xml.etree.ElementTree as ET
from urllib.parse import urlparse

VOTES = {"yea": "Yea", "aye": "Yea", "nay": "Nay", "no": "Nay",
         "present": "Present", "not voting": "Not voting"}
BIOGUIDE = re.compile(r"^[A-Z]\d{6}$")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def https(value, domains=None):
    require(isinstance(value, str), "missing source URL")
    u = urlparse(value)
    require(u.scheme == "https" and u.hostname and not u.username and not u.password,
            "expected HTTPS source URL")
    if domains:
        require(any(u.hostname == d or u.hostname.endswith("." + d) for d in domains),
                "unexpected official source domain")
    return value


def day(value):
    require(isinstance(value, str), "missing date")
    return date.fromisoformat(value).isoformat()


def read_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


def roster_map(data):
    rows = data["directory"]["members"]
    result = {m["id"]: m for m in rows}
    require(len(result) == len(rows), "duplicate current roster identifiers")
    return result


def votes_from_xml(path, chamber, crosswalk):
    # Input is the saved official XML, not arbitrary HTML or a partial search snippet.
    raw = Path(path).read_bytes()
    require(len(raw) <= 10_000_000 and b"<!ENTITY" not in raw.upper(),
            "unexpected XML size or entity declarations")
    root = ET.fromstring(raw)
    for e in root.iter():
        e.tag = e.tag.rsplit("}", 1)[-1]
    if chamber == "House":
        require(root.tag == "rollcall-vote", "not a House roll call")
        meta = root.find("vote-metadata")
        require(meta is not None, "missing House vote metadata")
        rows = []
        for row in root.findall(".//recorded-vote"):
            m = row.find("legislator")
            require(m is not None, "vote missing legislator")
            rows.append((m.get("name-id"), m.get("state"), row.findtext("vote"),
                         m.get("name-id"), (m.text or "").strip()))
        number = meta.findtext("rollcall-num")
        congress = meta.findtext("congress")
        session = meta.findtext("session")
        dt = meta.find("action-date")
        raw_date = dt.get("date") if dt is not None else None
        require(raw_date and len(raw_date) == 8 and raw_date.isdigit(), "missing House action date")
        vote_date = day(f"{raw_date[:4]}-{raw_date[4:6]}-{raw_date[6:]}")
        question = meta.findtext("vote-question")
    elif chamber == "Senate":
        require(root.tag == "roll_call_vote", "not a Senate roll call")
        rows = []
        for m in root.findall(".//members/member"):
            lis = m.findtext("lis_member_id")
            rows.append((crosswalk.get(lis), m.findtext("state"), m.findtext("vote_cast"),
                         lis, m.findtext("member_full") or m.findtext("last_name")))
        number, congress, session = (root.findtext(k) for k in ("vote_number", "congress", "session"))
        from datetime import datetime
        raw_date = (root.findtext("vote_date") or "").split(", ")
        require(len(raw_date) >= 2, "missing Senate vote date")
        vote_date = datetime.strptime(", ".join(raw_date[:2]), "%B %d, %Y").date().isoformat()
        question = root.findtext("vote_question_text") or root.findtext("vote_question")
    else:
        raise ValueError("chamber must be House or Senate")
    require(all((number, congress, session, question)) and rows, "incomplete roll call")
    out = []
    seen = set()
    for subject, state, vote, source_id, name in rows:
        require(source_id and source_id not in seen, "missing or duplicate official vote identifier")
        seen.add(source_id)
        vote = VOTES.get((vote or "").strip().casefold())
        require(vote, "unknown vote value")
        out.append(dict(subject=subject, source_id=source_id, state=state,
                        name=name, vote=vote))
    mapped = [row["subject"] for row in out if row["subject"]]
    require(len(mapped) == len(set(mapped)), "duplicate mapped voter ID")
    identity = f"{chamber}:{int(congress)}:{int(str(session).rstrip('stndrh'))}:{int(number)}"
    return identity, vote_date, question, out


def audit_vote(event, root, roster, crosswalk):
    chamber = event["chamber"]
    url = https(event["vote_source"], ("house.gov",) if chamber == "House" else ("senate.gov",))
    if "xml" in event:
        identity, vote_date, question, rows = votes_from_xml(root / event["xml"], chamber, crosswalk)
    else:
        # Complete table transcribed from the official roll-call page (not partial snippets).
        table = read_json(root / event["official_table"])
        identity, vote_date, question = table["action_id"], day(table["action_date"]), table["question"]
        require(identity.startswith(chamber + ":") and question, "invalid table metadata")
        rows = []
        for row in table["rows"]:
            source_id = row["source_id"]
            subject = source_id if chamber == "House" else crosswalk.get(source_id)
            vote = VOTES.get(row["vote"].strip().casefold())
            require(source_id and vote, "invalid table row")
            rows.append(dict(subject=subject, source_id=source_id, state=row["state"],
                             name=row["name"], vote=vote))
        require(rows and len({r["source_id"] for r in rows}) == len(rows), "duplicate or empty table")
        mapped = [r["subject"] for r in rows if r["subject"]]
        require(len(mapped) == len(set(mapped)), "duplicate mapped voter ID")
    require(identity == event["action_id"] and vote_date == day(event["action_date"]),
            "roll call identity/date mismatch")
    expected = event["official_counts"]
    actual = dict(Counter(row["vote"] for row in rows))
    require(all(k in VOTES.values() and type(v) is int and v >= 0 for k, v in expected.items()), "invalid official tally")
    require(all(actual.get(k, 0) == expected.get(k, 0) for k in VOTES.values()),
            "roll-call rows do not reconcile to published full tally")
    lookup = {row["subject"]: row for row in rows if row["subject"]}
    commitments = set()
    candidates, gaps = [], []
    for c in event["commitments"]:
        subject = c["subject"]
        require(BIOGUIDE.fullmatch(subject) and subject in roster, "noncurrent official")
        require(roster[subject]["chamber"] == chamber, "wrong chamber")
        require(c["commitment_id"] and c["position"].strip(), "missing commitment evidence")
        uid = subject, c["commitment_id"]
        require(uid not in commitments, "duplicate signatory/commitment")
        commitments.add(uid)
        pos_date = day(c["position_date"])
        require(pos_date <= vote_date, "later statement is not a prior commitment")
        source = https(c["source"])
        row = lookup.get(subject)
        if not row:
            gaps.append(dict(subject=subject, reason="No uniquely mapped official vote"))
            continue
        require(row["state"] == roster[subject]["state"], "mapped voter state mismatch")
        if row["vote"] in ("Not voting", "Present"):
            gaps.append(dict(subject=subject, vote=row["vote"], reason="No directional vote"))
            continue
        candidates.append(dict(subject=subject, commitment_id=c["commitment_id"],
            topic=event["topic"], action_id=identity, action_date=vote_date,
            position_date=pos_date, position=c["position"], position_source=source,
            vote_source=url, action_question=question, vote=row["vote"],
            review_status="manual_context_review_required"))
    return dict(action_id=identity, topic=event["topic"], official_counts=actual,
                vote_rows=len(rows), unmapped_rows=sum(not x["subject"] for x in rows),
                candidates=candidates, gaps=gaps)


def normalize_disclosures(rows, roster):
    # Only transcribed public official disclosure rows; no inference from party, donor, or transaction.
    evidence, seen = [], set()
    for row in rows:
        subject = row["subject"]
        require(subject in roster, "disclosure subject is not a current official")
        kind = row["kind"]
        require(kind in ("stock_transaction", "campaign_finance", "lobbying"), "unknown disclosure kind")
        require(row["filing_id"] and row["line_id"], "missing filing/line identifier")
        key = kind, row["filing_id"], row["line_id"]
        require(key not in seen, "duplicate filing line")
        seen.add(key)
        domain = ("house.gov", "senate.gov") if kind == "stock_transaction" else (
            ("fec.gov",) if kind == "campaign_finance" else ("senate.gov", "house.gov"))
        source = https(row["source"], domain)
        record = dict(subject=subject, kind=kind, filing_id=row["filing_id"],
                      line_id=row["line_id"], source=source, filing_date=day(row["filing_date"]),
                      amendment_of=row.get("amendment_of"), review_status="manual_context_review_required")
        if kind == "stock_transaction":
            require(row.get("asset") and row.get("transaction_type") and row.get("owner"), "missing transaction details")
            lo, hi = row.get("amount_min"), row.get("amount_max")
            require(lo is None or type(lo) is int and lo >= 0, "invalid lower bound")
            require(hi is None or type(hi) is int and hi >= 0, "invalid upper bound")
            require(lo is None or hi is None or lo <= hi, "inverted dollar range")
            record.update(asset=row["asset"], transaction_type=row["transaction_type"],
                          owner=row["owner"], transaction_date=day(row["transaction_date"]),
                          amount_min=lo, amount_max=hi, amount_as_reported=row.get("amount_as_reported"))
        else:
            require(row.get("description"), "missing campaign/lobbying filing context")
            record.update(description=row["description"], amount_as_reported=row.get("amount_as_reported"))
        evidence.append(record)
    # Do not sum: amended filings and overlapping transactions require review.
    return evidence


def stage(manifest, root, roster):
    crosswalk = manifest.get("senate_lis_to_bioguide", {})
    require(len(crosswalk.values()) == len(set(crosswalk.values())), "ambiguous Senate crosswalk")
    for key, value in crosswalk.items():
        require(key and value in roster and roster[value]["chamber"] == "Senate", "invalid Senate crosswalk")
    events = [audit_vote(e, root, roster, crosswalk) for e in manifest.get("events", [])]
    require(len({e["action_id"] for e in events}) == len(events), "duplicate vote actions in batch")
    filings = normalize_disclosures(manifest.get("disclosures", []), roster)
    return dict(schema=1, publication="review_only", events=events, disclosures=filings,
                actions=len(events), candidates=sum(len(e["candidates"]) for e in events),
                gaps=sum(len(e["gaps"]) for e in events))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--roster", required=True)
    parser.add_argument("--manifest", required=True)
    args = parser.parse_args()
    path = Path(args.manifest)
    print(json.dumps(stage(read_json(path), path.parent, roster_map(read_json(args.roster))),
                     ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
