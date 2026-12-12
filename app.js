/* Data transport only. Original styling, markup and display code remain unchanged in index.html. */
(() => {
  'use strict';
  const originalFetch = window.fetch.bind(window);
  const state = window.__sharedSheetState = {revision:null,loaded:false,lastError:null};
  let inflight;
  const decode = value => Uint8Array.from(atob(value), char => char.charCodeAt(0));
  async function readSheet() {
    if (inflight) return inflight;
    inflight = (async () => {
      const encoded = new URLSearchParams(location.hash.slice(1)).get('k');
      if (!encoded) throw Error('閲覧リンク全体（#k=以降を含む）から開いてください。');
      const normalized = encoded.replace(/-/g,'+').replace(/_/g,'/');
      const keyBytes = decode(normalized.padEnd(Math.ceil(normalized.length / 4) * 4,'='));
      const key = await crypto.subtle.importKey('raw',keyBytes,'AES-GCM',false,['decrypt']);
      const response = await originalFetch(new URL('sheet.enc.json?v='+Date.now(),location.href),{cache:'no-store',credentials:'omit'});
      if (!response.ok) throw Error('shared_sheet_http_'+response.status);
      const envelope = await response.json();
      if (envelope.format !== 'aes256gcm-gzip-v1') throw Error('shared_sheet_format');
      const plain = await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(envelope.iv),additionalData:new TextEncoder().encode('trading-progress-shared-v1')},key,decode(envelope.ciphertext));
      const expanded = await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
      const documentData = JSON.parse(new TextDecoder().decode(expanded));
      state.revision = documentData.revision; state.loaded = true; state.lastError = null; state.sheet = documentData.sheet;
      return documentData.sheet;
    })();
    try {return await inflight;} catch(error) {state.lastError=String(error.message||error);throw error;} finally {inflight=null;}
  }
  window.fetch = async (input,init) => {
    const url = new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);
    if (url.origin===location.origin && url.pathname==='/api/sheet') {
      return new Response(JSON.stringify(await readSheet()),{status:200,headers:{'Content-Type':'application/json','Cache-Control':'no-store'}});
    }
    if (url.origin===location.origin && url.pathname==='/api/tools') {
      return new Response('[]',{status:200,headers:{'Content-Type':'application/json'}});
    }
    if (url.origin===location.origin && url.pathname.startsWith('/api/tools/')) {
      return new Response(JSON.stringify({error:'use_authenticated_shared_cli'}),{status:403,headers:{'Content-Type':'application/json'}});
    }
    return originalFetch(input,init);
  };
})();
