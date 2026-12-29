// Both the teacher viewer and the board use these protected files. Access
// still requires a teacher session and permission to read the relevant key.
'use strict';
window.createTeacherFiles = function (sb, defaultVersion) {
  const keys = new Map();

  function decode64(value) {
    return Uint8Array.from(atob(value), ch => ch.charCodeAt(0));
  }

  async function loadKey(name) {
    const {data} = await sb.from('edu_secrets').select('value').eq('name', name).maybeSingle();
    if (!data) throw new Error('nokey');
    return crypto.subtle.importKey('raw', decode64(data.value), 'AES-GCM', false, ['decrypt']);
  }

  async function open(path, version = defaultVersion, secret = 'content_key') {
    if (/^t\/(?:(?:a21|ma27|mg25|g22)|ws(?:a21|ma27|mg25|22)|files\/ws(?:a21|ma27|mg25|22)-teacher\.pdf)\.bin$/.test(path)) {
      secret = 'informatics_content_key';
    }
    if (/^t\/(?:files\/wsa(?:19|20)-teacher\.pdf|(?:ws)?a(?:19|20))\.bin$/.test(path)) {
      secret = 'informatics_content_key';
    }
    if (!keys.has(secret)) keys.set(secret, loadKey(secret));
    const pending = keys.get(secret);
    try {
      const key = await pending;
      const response = version ? await fetch(path + '?v=' + encodeURIComponent(version))
        : await fetch(path, {cache:'no-cache'});
      if (!response.ok) throw new Error('nofile');
      const buf = new Uint8Array(await response.arrayBuffer());
      return await crypto.subtle.decrypt({name:'AES-GCM', iv:buf.slice(0,12)}, key, buf.slice(12));
    } catch (error) {
      // Allow a retry after a transient network error or a change of edition.
      if (keys.get(secret) === pending) keys.delete(secret);
      throw error;
    }
  }

  return {open, decode64};
};
