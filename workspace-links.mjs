// Pure presentation transform. No access grants or filesystem probes. Only
// remap an absolute DrvFS address within the session's Windows workspace.
function drivePath(value) {
  if (typeof value!=='string' || value.length>4096 || !value.isWellFormed()) return;
  const p=value.replaceAll('\\','/').replace(/^\/mnt\/([a-z])\//, '$1:/');
  if (!/^[a-z]:\//i.test(p)) return;
  const parts=p.slice(3).split('/').filter(Boolean);
  if (!parts.length || parts.some(part=>/[<>:"|?*#\x00-\x1f\x7f]|[ .]$/.test(part) || /^(?:aux|con|nul|prn|com\d|lpt\d)(?:\.|$)/i.test(part)))return;
  return p[0].toUpperCase()+':/'+parts.join('/');
}
export function workspaceLinks(text,cwd) {
  const root=drivePath(cwd);
  if (!root || typeof text!=='string' || !text.includes('](') || text.length>262144) return text;
  let fence='';
  return text.split('\n').map(line=>{
    const mark=/^ {0,3}(`{3,}|~{3,})/.exec(line);
    if(mark){if(!fence)fence=mark[1];else if(mark[1].startsWith(fence))fence='';return line;}
    if(fence || /^(?: {4}|\t)/.test(line))return line;
    return line.replace(/`+[^`\n]*`+|(?<!\\)(!?\[[^\]\n`]{0,300}\])\(\s*(?:<([^>\n]{1,4096})>|((?:[^()\s]|\([^()\s]{1,256}\)){1,4096}))\s*\)/g,(whole,label,quoted,ordinary)=>{
      if(!label)return whole;
      let decoded;
      try{decoded=decodeURIComponent(quoted??ordinary);}catch{return whole;}
      const target=drivePath(decoded.replace(/^sandbox:(?=\/mnt\/)/,''));
      if(!target?.startsWith(root+'/'))return whole;
      const relative=target.slice(root.length+1);
      if(/[%`]/.test(relative))return whole;
      return `${label}(<./${relative}>)`;
    });
  }).join('\n');
}
