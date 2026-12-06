/* Deterministic grouping of sanitized announcements; no I/O or DOM. */
(function(root){
  'use strict';
  const WINDOW_MS=10*60*1000;
  const id=v=>typeof v==='string'&&/^\d{17,20}$/.test(v);
  const chronological=(a,b)=>Date.parse(a.published)-Date.parse(b.published)||a.id.length-b.id.length||a.id.localeCompare(b.id);
  function groupNews(messages,{joinNearby=true}={}){
    const unique=new Map();
    for(const m of Array.isArray(messages)?messages:[]){
      if(!m||!id(m.id)||!Number.isFinite(Date.parse(m.published)))continue;
      if(!unique.has(m.id))unique.set(m.id,m);
    }
    const ordered=[...unique.values()].sort(chronological);
    const groups=[],assigned=new Map();
    let timeRoot=null;
    function start(item,orphan=false){
      const group={id:item.id,root:item,parts:[],pinned:item.pinned===true,updated:item.published,orphan};
      groups.push(group);assigned.set(item.id,{group,kind:'root',depth:0,item});return group;
    }
    function append(group,item,kind,parent=null){
      const depth=kind==='reply'?Math.min(12,(parent?.depth||0)+1):0;
      const part={item,kind,depth,parent_id:parent?.item.id||group.id,
        parent_kind:parent?.kind||'root',parent_published:parent?.item.published||group.root.published};
      group.parts.push(part);group.pinned||=item.pinned===true;group.updated=item.published;
      assigned.set(item.id,{group,kind,depth,item});
    }
    for(const item of ordered){
      // Explicit reply chains override time-based grouping, even days later.
      if(item.is_reply===true||id(item.reply_to)){
        const parent=assigned.get(item.reply_to);
        if(parent)append(parent.group,item,'reply',parent);
        else start(item,true); // unavailable/deleted/out-of-window target
        continue;
      }
      if(joinNearby&&timeRoot&&Date.parse(item.published)-Date.parse(timeRoot.root.published)<=WINDOW_MS){
        append(timeRoot,item,'continuation');
      }else{
        timeRoot=start(item);
      }
    }
    return groups.sort((a,b)=>Date.parse(b.updated)-Date.parse(a.updated)||chronological(b.root,a.root));
  }
  const api=Object.freeze({groupNews,WINDOW_MS});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.NewsGroups=api;
})(typeof window==='object'?window:globalThis);
