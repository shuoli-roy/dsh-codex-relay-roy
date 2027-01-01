// Pure migration planning: does not edit profile or invoke the plugin manager.
// Keep existing preset/provider/config IDs as compatibility aliases for stored sessions.
// dsh-codex-relay replaces every legacy relay bundle; the legacy names below are
// recognised only as migration inputs and must never be enabled alongside it.
export const RELAY_BUNDLE='dsh-codex-relay';
const LEGACY_RELAY_BUNDLES=['dsh-codex-native-wsl','dsh-relay-codex','dsh-codex-relay-roy'];
export function planRelayUpgrade(manifest){
 if(manifest?.name!=='dsh-profile-desktop'||!Array.isArray(manifest?.dsh?.profile?.bundles))throw new Error('Expected initialized official desktop profile');
 const bundles=manifest.dsh.profile.bundles;
 if(!bundles.every(x=>typeof x==='string'))throw new Error('Unknown bundle declaration');
 if(bundles.some(x=>['relay-dsh-plugin-codex','relay-dsh-plugin-session-import'].includes(x)))throw new Error('Conflicting independently enabled relay/import bundle; inspect manually');
 let seen=false;const after=[];
 for(const id of bundles){if(LEGACY_RELAY_BUNDLES.includes(id)||id===RELAY_BUNDLE){if(!seen){after.push(RELAY_BUNDLE);seen=true;}}else after.push(id);}
 if(!seen)after.push(RELAY_BUNDLE);
 return {...manifest,dsh:{...manifest.dsh,profile:{...manifest.dsh.profile,bundles:after}}};
}
