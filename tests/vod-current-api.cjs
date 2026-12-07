/* Run: node tests/vod-current-api.cjs. Captured list metadata (signed thumbnail URLs omitted);
 * synthetic playback URL, never a recorded session token. */
const assert=require('node:assert/strict');
const fs=require('node:fs');
const fixture={
  "data": [
    {
      "id": "01a24dfe-9278-7912-9f95-0a3e6f3481e6",
      "start_time": "2026-12-07T00:54:19Z",
      "original_expires_at": "2026-12-14T00:54:19Z",
      "duration": 9498,
      "viewer_count": 197,
      "category": {
        "name": "Just Chatting"
      },
      "title": "UN día me voy y se pudre todo | Domingo de HARDCORE con desinformación de por medio🧉",
      "channel": {
        "id": 30993522,
        "slug": "eskrotos",
        "username": "Eskrotos"
      },
      "status": "public",
      "is_live": false,
      "recording_url": "",
      "thumbnail": {
        "src": "https://web.kick.com/api/v1/videos/01a24dfe-9278-7912-9f95-0a3e6f3481e6/thumbnails/9391000.jpeg?cwt=TEST_ONLY"
      }
    },
    {
      "id": "01a24da2-7088-7187-bf76-e6a3776f2d44",
      "start_time": "2026-12-06T23:13:41Z",
      "original_expires_at": "2026-12-13T23:13:41Z",
      "duration": 5676,
      "viewer_count": 197,
      "category": {
        "name": "Just Chatting"
      },
      "title": "UN día me voy y se pudre todo | Domingo de HARDCORE con desinformación de por medio🧉",
      "channel": {
        "id": 30993522,
        "slug": "eskrotos",
        "username": "Eskrotos"
      },
      "status": "public",
      "is_live": false,
      "recording_url": "",
      "thumbnail": {
        "src": "https://web.kick.com/api/v1/videos/01a24da2-7088-7187-bf76-e6a3776f2d44/thumbnails/9391000.jpeg?cwt=TEST_ONLY"
      }
    },
    {
      "id": "01a24d5d-1a88-7743-ba49-1cedcdab3518",
      "start_time": "2026-12-06T21:57:57Z",
      "original_expires_at": "2026-12-13T21:57:57Z",
      "duration": 4482,
      "viewer_count": 164,
      "category": {
        "name": "Just Chatting"
      },
      "title": "UN día me voy y se pudre todo | Domingo de HARDCORE con desinformación de por medio🧉",
      "channel": {
        "id": 30993522,
        "slug": "eskrotos",
        "username": "Eskrotos"
      },
      "status": "public",
      "is_live": false,
      "recording_url": "",
      "thumbnail": {
        "src": "https://web.kick.com/api/v1/videos/01a24d5d-1a88-7743-ba49-1cedcdab3518/thumbnails/9391000.jpeg?cwt=TEST_ONLY"
      }
    },
    {
      "id": "01a242ed-0f90-7561-a64f-6e55df45d930",
      "start_time": "2026-12-04T21:19:22Z",
      "original_expires_at": "2026-12-11T21:19:22Z",
      "duration": 18782,
      "viewer_count": 199,
      "category": {
        "name": "Tibia"
      },
      "title": "VIERNES CON V DE GOLF IT CON UNOS SERES EXTRAVAGANTES🧉",
      "channel": {
        "id": 30993522,
        "slug": "eskrotos",
        "username": "Eskrotos"
      },
      "status": "public",
      "is_live": false,
      "recording_url": "",
      "thumbnail": {
        "src": "https://web.kick.com/api/v1/videos/01a242ed-0f90-7561-a64f-6e55df45d930/thumbnails/9391000.jpeg?cwt=TEST_ONLY"
      }
    },
    {
      "id": "01a23df1-edf8-77ba-8a26-d0a093c00045",
      "start_time": "2026-12-03T22:06:35Z",
      "original_expires_at": "2026-12-10T22:06:35Z",
      "duration": 18493,
      "viewer_count": 185,
      "category": {
        "name": "Tibia"
      },
      "title": "FELIZ JUEVES | Extraño a Cuero ¿QUÉ SALE HOY?🧉",
      "channel": {
        "id": 30993522,
        "slug": "eskrotos",
        "username": "Eskrotos"
      },
      "status": "public",
      "is_live": false,
      "recording_url": "",
      "thumbnail": {
        "src": "https://web.kick.com/api/v1/videos/01a23df1-edf8-77ba-8a26-d0a093c00045/thumbnails/9391000.jpeg?cwt=TEST_ONLY"
      }
    },
    {
      "id": "01a238a3-64d0-7b42-852f-97d345b6cc99",
      "start_time": "2026-12-02T21:22:42Z",
      "original_expires_at": "2026-12-09T21:22:42Z",
      "duration": 19863,
      "viewer_count": 231,
      "category": {
        "name": "Team Fortress 2"
      },
      "title": "Miércoles con M de AAAAAAAAAAAAA🧉",
      "channel": {
        "id": 30993522,
        "slug": "eskrotos",
        "username": "Eskrotos"
      },
      "status": "public",
      "is_live": false,
      "recording_url": "",
      "thumbnail": {
        "src": "https://web.kick.com/api/v1/videos/01a238a3-64d0-7b42-852f-97d345b6cc99/thumbnails/9391000.jpeg?cwt=TEST_ONLY"
      }
    },
    {
      "id": "01a233b1-cca0-7f38-bb30-2becc36980ef",
      "start_time": "2026-12-01T22:20:20Z",
      "original_expires_at": "2026-12-08T22:20:20Z",
      "duration": 18291,
      "viewer_count": 205,
      "category": {
        "name": "Grand Theft Auto: San Andreas"
      },
      "title": "A CAZAR MISTERIOS | GTA San Andreas MISTERIX CHAOS MOD🧉",
      "channel": {
        "id": 30993522,
        "slug": "eskrotos",
        "username": "Eskrotos"
      },
      "status": "public",
      "is_live": false,
      "recording_url": "",
      "thumbnail": {
        "src": "https://web.kick.com/api/v1/videos/01a233b1-cca0-7f38-bb30-2becc36980ef/thumbnails/9391000.jpeg?cwt=TEST_ONLY"
      }
    },
    {
      "id": "01a22e8b-3dd8-7266-93d5-47b482b23e12",
      "start_time": "2026-11-30T22:20:07Z",
      "original_expires_at": "2026-12-07T22:20:07Z",
      "duration": 20320,
      "viewer_count": 206,
      "category": {
        "name": "Tibia"
      },
      "title": "VOLVE INVIERNO, YA NO SOPORTO ESTO | LUNES DE... Nada🧉",
      "channel": {
        "id": 30993522,
        "slug": "eskrotos",
        "username": "Eskrotos"
      },
      "status": "public",
      "is_live": false,
      "recording_url": "",
      "thumbnail": {
        "src": "https://web.kick.com/api/v1/videos/01a22e8b-3dd8-7266-93d5-47b482b23e12/thumbnails/9391000.jpeg?cwt=TEST_ONLY"
      }
    }
  ],
  "message": "Success"
};
const friday=fixture.data[3],manifest='https://stream.kick.com/test/media/hls/master.m3u8';
let detail={...friday,recording_url:manifest},calls=[],now=Date.parse('2026-12-07T14:24:00Z');
class MockDate extends Date{static now(){return now}}
const window={};
const fetch=async(url,opts)=>{calls.push({url,method:opts.method,credentials:opts.credentials});return{ok:true,json:async()=>url.endsWith('/vods')?fixture:{data:detail}}};
new Function('window','Date','fetch',fs.readFileSync('assets/api.js','utf8'))(window,MockDate,fetch);
const D=window.EskroData;
(async()=>{
  assert.equal((await D.vods()).length,8);
  assert.equal(calls.length,1);
  assert.equal(D.vodURL(friday),'https://kick.com/eskrotos/videos/'+friday.id);
  assert.equal(D.vodThumbnail(friday),'https://web.kick.com/api/v1/videos/'+friday.id+'/thumbnail.jpeg');
  assert(D.vodThumbnailFallback(friday));
  assert.deepEqual(await D.vodSources(friday),[{url:manifest,mode:'native'},{url:manifest,mode:'hlsjs'}]);
  assert.equal(calls[1].url,'https://eskrotos-contact.contacto-eskrotos.workers.dev/vods/'+friday.id);
  assert(calls.every(c=>c.method==='GET'&&c.credentials==='omit'));
  for(const patch of [{status:'subscriber_only'},{is_live:true},{channel:{id:123,slug:'other'}},{id:fixture.data[0].id},{recording_url:''},{recording_url:'https://example.invalid/master.m3u8'},{original_expires_at:'2026-12-01T00:00:00Z'}]){
    detail={...friday,recording_url:manifest,...patch};assert.deepEqual(await D.vodSources(friday),[]);
  }
  const before=calls.length;
  assert.deepEqual(await D.vodSources({...friday,status:'private'}),[]);
  const ctl=new AbortController();ctl.abort();assert.deepEqual(await D.vodSources(friday,ctl.signal),[]);
  assert.equal(calls.length,before);
  now=Date.parse('2026-12-07T23:00:00Z');assert.equal((await D.vods()).length,7);
  assert.equal(D.vodURL({video:{uuid:'05cf4c60-97d8-48c4-85ff-48f218afa68f',status:'public'}}),null);
  console.log('Current VOD API regression OK');
})().catch(e=>{console.error(e);process.exitCode=1;});
