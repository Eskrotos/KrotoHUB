/* Run from repository root: node tests/news-regression.cjs */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {groupNews}=require('../assets/news-groups.js');
const mid=i=>String(100000000000000000n+BigInt(i));
const stamp=m=>new Date(Date.UTC(2026,11,1,12,0)+m*60000).toISOString();
const item=(i,m,extra={})=>({id:mid(i),published:stamp(m),body:'Message '+i,attachments:[],embeds:[],...extra});
const rows=[item(1,0),item(2,9),item(3,10),item(4,11),item(5,12,{is_reply:true,reply_to:mid(1)}),item(6,30,{is_reply:true,reply_to:mid(5),pinned:true}),item(7,31,{is_reply:true,reply_to:mid(2)}),item(8,32,{is_reply:true,reply_to:mid(99)}),item(9,33),item(10,35)];
const grouped=groupNews([...rows].reverse().concat(rows[0]));
assert.equal(grouped.length,4);
const first=grouped.find(x=>x.id===mid(1));
assert.deepEqual(first.parts.map(x=>x.item.id),[2,3,5,6,7].map(mid));
assert.deepEqual(first.parts.map(x=>x.kind),['continuation','continuation','reply','reply','reply']);
assert.equal(first.parts[3].depth,2);
assert.equal(first.pinned,true);
assert.equal(grouped.find(x=>x.id===mid(4)).parts.length,0);
assert.equal(grouped.find(x=>x.id===mid(8)).orphan,true);
assert.equal(grouped.find(x=>x.id===mid(9)).parts.length,1);
assert.equal(groupNews(rows.slice(0,3),{joinNearby:false}).length,3);
const source=fs.readFileSync('serverless/news-worker.js','utf8');
const guild=mid(900),channel=mid(901),other=mid(902);
const raw=(i,m,extra={})=>({id:mid(i),channel_id:channel,guild_id:guild,type:0,content:'test '+i,timestamp:stamp(m),attachments:[],embeds:[],...extra});
const ref=i=>({type:0,message_id:mid(i),channel_id:channel,guild_id:guild});
const old=raw(51,-1000,{content:'Original '+'X'.repeat(10000)});
const replies=[raw(52,50,{type:19,message_reference:ref(51),referenced_message:old}),
raw(53,51,{type:19,message_reference:ref(52)}),
raw(54,52,{type:19,message_reference:{...ref(57),channel_id:other},referenced_message:raw(57,-20,{channel_id:other,content:'DO NOT DISCLOSE'})}),
raw(55,53,{type:19,message_reference:ref(56)}),
raw(58,54,{type:19,message_reference:ref(59),referenced_message:null}),
raw(60,55,{type:19,message_reference:{...ref(61),type:1},referenced_message:raw(61,1,{content:'FORWARD PRIVATE'})})];
const calls=[];
const discord=async path=>{calls.push(path);if(path==='/channels/'+channel)return {id:channel,guild_id:guild,type:0};if(path.endsWith('/messages?limit=100'))return replies;if(path.endsWith('/messages/pins?limit=50'))return {items:[]};if(path.endsWith('/messages/'+mid(56)))return raw(56,-2000);throw Error('unexpected path '+path);};
const worker=source.replace(/async function discord\(path,token,timeout=8000\)\{[\s\S]*?(?=function collectChannelIds)/,'const discord=mockDiscord;\n').replace('export async function handleNews','async function handleNews');
(async()=>{
  const {snapshot}=new Function('mockDiscord',worker+'\nreturn {snapshot};')(discord);
  const result=await snapshot({},guild,channel,'fake-token');
  assert.equal(result.schema_version,2);
  assert.equal(result.messages.find(x=>x.id===mid(51)).body.length,10009);
  assert(result.messages.some(x=>x.id===mid(56)));
  assert(!result.messages.some(x=>[57,59,61].map(mid).includes(x.id)));
  assert.equal(result.messages.find(x=>x.id===mid(54)).reply_to,null);
  assert.equal(result.messages.find(x=>x.id===mid(60)).reply_to,null);
  assert.equal(calls.length,4);
  const forward=raw(70,56,{content:'',message_reference:{type:1,guild_id:guild,channel_id:other,message_id:mid(80)},message_snapshots:[{message:{type:0,content:'<@'+mid(99)+'> Ver <#'+other+'>',timestamp:stamp(1),attachments:[{filename:'clip.mp4',content_type:'video/mp4',url:'https://cdn.discordapp.com/attachments/'+other+'/'+mid(80)+'/clip.mp4'}],author:{username:'private'}}}]});
  const forwardCalls=[];
  const {snapshot:read}=new Function('mockDiscord',worker+'\nreturn {snapshot};')(async path=>{
    forwardCalls.push(path);
    if(path==='/channels/'+channel)return {id:channel,guild_id:guild,type:0,name:'anuncios'};
    if(path.endsWith('/messages?limit=100'))return [raw(69,55),forward];
    if(path.endsWith('/messages/pins?limit=50'))return {items:[]};
    if(path==='/channels/'+other)return {id:other,guild_id:guild,name:'capturas_y_más',type:0};
    throw Error('unexpected path '+path);
  });
  const next=await read({},guild,channel,'fake-token');
  const copy=next.messages.find(m=>m.id===mid(70));
  assert.equal(copy.forwarded.length,1);
  assert.equal(copy.forwarded[0].body,'Ver <#'+other+'>');
  assert.equal(copy.forwarded[0].attachments[0].video,true);
  assert.equal(copy.forwarded[0].author,undefined);
  assert.equal(copy.reply_to,null);
  assert.equal(next.channel_mentions[other].name,'capturas_y_más');
  assert.equal(groupNews(next.messages)[0].parts[0].item.id,mid(70));
  assert.equal(forwardCalls.length,4);
  console.log('News grouping, safe reply recovery, forwarded copies and channel labels OK');
})().catch(e=>{console.error(e);process.exitCode=1;});
