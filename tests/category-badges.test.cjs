// Verify the same renderer handles the mixed homepage, tab selection and direct routes.
const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict"),path=require("node:path");
const source=fs.readFileSync(process.argv[2]||path.join(__dirname,"..","app.js"),"utf8").split("// Compact cross-publisher coverage;")[0];
for(const route of [undefined,"Opinion","Politics","Business","U.S. News","Health","International","Technology","Entertainment","Sports","Lifestyle"]){
 const context={document:{documentElement:{dataset:{pageCategory:route}}},Intl,URL,assert,coverageMarkup:()=>"",route};
 vm.createContext(context);
 vm.runInContext(source+`
 const story={category:route||"Opinion",title:"Example story",source:"Example publisher",link:"https://example.org/story",published:"2026-12-30T00:00:00Z",image:"https://example.org/image.jpg"};
 const badge=html=>html.includes('class="category category-');
 for(const lead of [false,true]){
  assert.equal(badge(card(story,lead)),!route,"direct category route must omit its own badge");
  assert.ok(card(story,lead).includes("Example publisher"),"publisher attribution remains visible");
  active="All";assert.equal(badge(card(story,lead)),true,"mixed homepage keeps category badges");
  active=story.category;assert.equal(badge(card(story,lead)),false,"same-category tab removes badge");
  active="All";assert.equal(badge(card(story,lead)),true,"returning home restores badge");
  active="Politics";if(story.category!=="Politics")assert.equal(badge(card(story,lead)),true,"mixed category still identified");
  active=route||"All";
 }
 `,context);
}
console.log("Category badge tests passed for homepage, all ten routes, tab navigation, lead and ordinary cards.");
