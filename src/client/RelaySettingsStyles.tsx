// Settings-only stylesheet owned by the React subtree: no document/head writes.
// Geometry follows connect's embedded settings page; colors use inspected DSH tokens.
const styles = `
[data-roy-relay-settings] { color:var(--dsw-alias-label-primary); font-size:14px; line-height:1.5; min-width:0; }
[data-roy-relay-settings] *, [data-roy-relay-settings] *::before, [data-roy-relay-settings] *::after { box-sizing:border-box; }
[data-roy-relay-settings] [hidden] { display:none !important; }
[data-roy-relay-settings] :is(button,input,select,summary,a,[tabindex]):focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:3px; }
[data-roy-relay-settings] :is(button,input,select):disabled { opacity:.48; cursor:not-allowed; }
[data-roy-relay-settings] :is(p,h3,h4,dl) { margin:0; }
[data-roy-relay-settings] :is(code,dd,p) { overflow-wrap:anywhere; }
[data-roy-relay-settings] code { font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; font-size:12px; }
[data-roy-relay-settings].ytd_GW_card { border:0; border-radius:0; background:transparent; padding:0; margin:0; max-width:none; }
[data-roy-relay-settings] .roy-modes { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(160px,100%),1fr)); gap:6px; border-radius:12px; padding:4px; background:var(--dsw-alias-bg-layer-2); }
[data-roy-relay-settings] .roy-modes button { min-width:0; padding:10px 12px; border-radius:9px; border:1px solid transparent; color:inherit; cursor:pointer; font:inherit; font-weight:500; }
[data-roy-relay-settings] .roy-modes button[aria-pressed=true] { color:var(--dsw-alias-bg-base); background:var(--dsw-alias-label-primary); opacity:1; cursor:default; }
[data-roy-relay-settings] .roy-modes button[aria-pressed=false] { background:var(--dsw-alias-bg-layer-1); border-color:var(--dsw-alias-border-l2); }
[data-roy-relay-settings] .roy-modes button[aria-pressed=false]:hover:not(:disabled) { border-color:var(--dsw-alias-brand-primary); }
[data-roy-relay-settings] .roy-reveal { display:flex; flex-direction:column; align-items:flex-start; gap:8px; min-width:0; }
[data-roy-relay-settings] .roy-reveal textarea { overflow-wrap:anywhere; user-select:text; resize:vertical; font-family:ui-monospace,monospace; }
[data-roy-relay-settings] .roy-relay-tabs { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(120px,100%),1fr)); gap:8px; padding-top:2px; margin-bottom:14px; }
[data-roy-relay-settings] .roy-relay-tab { min-height:54px; min-width:0; padding:6px 14px; border:1px solid var(--dsw-alias-border-l2); border-radius:10px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; text-align:left; cursor:pointer; display:flex; flex-direction:column; justify-content:center; gap:2px; }
[data-roy-relay-settings] .roy-relay-tab:hover { background:var(--dsw-alias-bg-layer-2); }
[data-roy-relay-settings] .roy-relay-tab[aria-selected=true] { border-color:var(--dsw-alias-label-primary); background:var(--dsw-alias-bg-layer-2); }
[data-roy-relay-settings] .roy-relay-tab-title { display:flex; align-items:center; flex-wrap:wrap; gap:6px; font-size:14px; line-height:20px; font-weight:500; }
[data-roy-relay-settings] .roy-relay-tab-summary { display:block; max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:11px; line-height:16px; color:var(--dsw-alias-label-secondary); }
[data-roy-relay-settings] .roy-relay-panel { display:flex; flex-direction:column; gap:18px; min-width:0; }
[data-roy-relay-settings] .ytd_GW_body { display:flex; flex-direction:column; gap:14px; margin:0; padding:0; border:0; }
[data-roy-relay-settings] :is(.ytd_GW_legacySection,.ytd_GW_cliSection,.exO8OG_section,.fsFOfq_section) { display:flex; flex-direction:column; gap:14px; min-width:0; padding-top:18px; border-top:1px solid var(--dsw-alias-border-l2); }
[data-roy-relay-settings] :is(.ytd_GW_sectionTitle,.ytd_GW_contextTitle,.exO8OG_title,.exO8OG_sectionTitle,.exO8OG_formTitle,.fsFOfq_title) { font-size:14px; line-height:20px; font-weight:600; color:var(--dsw-alias-label-primary); }
[data-roy-relay-settings] :is(.ytd_GW_hint,.ytd_GW_readOnly,.exO8OG_description,.exO8OG_guidance,.exO8OG_readOnly,.fsFOfq_hint) { color:var(--dsw-alias-label-secondary); font-size:13px; line-height:20px; }
[data-roy-relay-settings] :is(.ytd_GW_error,.ytd_GW_failed,.exO8OG_error,.fsFOfq_error) { color:var(--dsw-alias-state-error-primary); font-size:13px; line-height:20px; }
[data-roy-relay-settings] .fsFOfq_notice { color:var(--dsw-alias-state-success-primary); font-size:13px; line-height:20px; }
[data-roy-relay-settings] :is(.ytd_GW_grid,.ytd_GW_contextGrid,.exO8OG_grid) { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr)); gap:12px; }
[data-roy-relay-settings] .ytd_GW_cliGrid { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(170px,100%),1fr)); gap:12px; }
[data-roy-relay-settings] :is(.ytd_GW_field,.exO8OG_field) { display:flex; flex-direction:column; gap:6px; min-width:0; padding:0; }
[data-roy-relay-settings] :is(.ytd_GW_label,.exO8OG_label) { font-size:13px; line-height:20px; font-weight:500; }
[data-roy-relay-settings] :is(.ytd_GW_input,.ytd_GW_select,.exO8OG_input,.roy-api-input) { width:100%; min-width:0; min-height:36px; padding:7px 10px; border:1px solid var(--dsw-alias-border-l2); border-radius:8px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; font-size:13px; }
[data-roy-relay-settings] :is(input,select)[aria-invalid=true] { border-color:var(--dsw-alias-state-error-primary); }
[data-roy-relay-settings] :is(.ytd_GW_save,.ytd_GW_discard,.ytd_GW_reset,.exO8OG_primary,.exO8OG_secondary,.exO8OG_danger,.fsFOfq_primary,.fsFOfq_secondary,.fsFOfq_danger,.roy_network_secondary,.fsFOfq_link) { display:inline-flex; align-items:center; justify-content:center; flex-shrink:0; max-width:100%; min-height:34px; padding:6px 14px; border:1px solid var(--dsw-alias-border-l2); border-radius:18px; background:var(--dsw-alias-bg-layer-1); color:var(--dsw-alias-label-primary); font:inherit; font-size:13px; line-height:20px; text-align:center; text-decoration:none; cursor:pointer; overflow-wrap:anywhere; }
[data-roy-relay-settings] :is(.ytd_GW_save,.exO8OG_primary,.fsFOfq_primary) { background:var(--dsw-alias-label-primary); border-color:var(--dsw-alias-label-primary); color:var(--dsw-alias-bg-base); }
[data-roy-relay-settings] :is(.exO8OG_danger,.fsFOfq_danger) { color:var(--dsw-alias-state-error-primary); }
[data-roy-relay-settings] :is(.ytd_GW_discard,.ytd_GW_reset,.exO8OG_secondary,.exO8OG_danger,.fsFOfq_secondary,.fsFOfq_danger,.roy_network_secondary,.fsFOfq_link):hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); }
[data-roy-relay-settings] :is(.ytd_GW_save,.exO8OG_primary,.fsFOfq_primary):hover:not(:disabled) { opacity:.85; }
[data-roy-relay-settings] .ytd_GW_reset { color:var(--dsw-alias-label-secondary); }
[data-roy-relay-settings] :is(.ytd_GW_footer,.exO8OG_formActions) { display:flex; flex-wrap:wrap; align-items:center; justify-content:flex-end; gap:8px; padding-top:12px; margin-top:4px; border-top:1px solid var(--dsw-alias-border-l2); }
[data-roy-relay-settings] .ytd_GW_footer :is(.ytd_GW_reset,.ytd_GW_failed) { margin-right:auto; }
[data-roy-relay-settings] .ytd_GW_footer button, [data-roy-relay-settings] .roy_network_section button { min-height:44px; }
[data-roy-relay-settings] :is(.ytd_GW_badges,.exO8OG_actions,.exO8OG_confirmationActions,.fsFOfq_accountActions,.fsFOfq_errorRow,.roy_network_actions) { display:flex; flex-wrap:wrap; align-items:center; gap:8px; }
[data-roy-relay-settings] :is(.ytd_GW_badge,.exO8OG_active) { display:inline-flex; align-items:center; padding:0 6px; border-radius:999px; font-size:11px; line-height:18px; font-weight:500; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-label-secondary); }
[data-roy-relay-settings] .exO8OG_active { color:var(--dsw-alias-state-success-primary); }
[data-roy-relay-settings] .ytd_GW_advanced { border:1px solid var(--dsw-alias-border-l2); border-radius:10px; padding:12px 14px; }
[data-roy-relay-settings] .ytd_GW_advanced summary { cursor:pointer; font-size:13px; font-weight:500; }
[data-roy-relay-settings] .ytd_GW_advanced[open] summary { margin-bottom:14px; }
[data-roy-relay-settings] .ytd_GW_contextBlock { display:flex; flex-direction:column; gap:12px; padding-top:18px; border-top:1px solid var(--dsw-alias-border-l2); }
[data-roy-relay-settings] .ytd_GW_resolvedPath { display:block; margin-top:4px; }
[data-roy-relay-settings] :is(.exO8OG_heading,.exO8OG_profileHeading) { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; }
[data-roy-relay-settings] .exO8OG_heading > div { min-width:0; flex:1 1 200px; }
[data-roy-relay-settings] .exO8OG_description { margin-top:4px; }
[data-roy-relay-settings] :is(.exO8OG_current,.exO8OG_form,.roy_network_summary) { padding:14px 16px; border:1px solid var(--dsw-alias-border-l2); border-radius:10px; background:var(--dsw-alias-bg-layer-2); }
[data-roy-relay-settings] :is(.exO8OG_current,.exO8OG_saved,.exO8OG_form) { display:flex; flex-direction:column; gap:12px; min-width:0; }
[data-roy-relay-settings] :is(.exO8OG_values,.exO8OG_profileValues,.roy_network_summary) { display:grid; grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr)); gap:12px; }
[data-roy-relay-settings] :is(.exO8OG_values,.exO8OG_profileValues,.roy_network_summary) > div { min-width:0; }
[data-roy-relay-settings] dt { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:20px; }
[data-roy-relay-settings] dd { margin:2px 0 0; font-size:13px; line-height:20px; }
[data-roy-relay-settings] .exO8OG_savedHeading { display:flex; flex-direction:column; gap:4px; }
[data-roy-relay-settings] .exO8OG_switchWarning { color:var(--dsw-alias-label-secondary); font-size:12px; line-height:18px; }
[data-roy-relay-settings] .exO8OG_list { margin:0; padding:0; list-style:none; border:1px solid var(--dsw-alias-border-l2); border-radius:10px; overflow:hidden; }
[data-roy-relay-settings] .exO8OG_profile { display:flex; flex-direction:column; gap:12px; padding:12px 14px; background:var(--dsw-alias-bg-layer-1); }
[data-roy-relay-settings] .exO8OG_profile + .exO8OG_profile { border-top:1px solid var(--dsw-alias-border-l2); }
[data-roy-relay-settings] .exO8OG_profileName { min-width:0; overflow-wrap:anywhere; font-size:14px; line-height:20px; font-weight:500; }
[data-roy-relay-settings] .exO8OG_empty { padding:14px 16px; border:1px dashed var(--dsw-alias-border-l2); border-radius:10px; color:var(--dsw-alias-label-secondary); font-size:13px; }
[data-roy-relay-settings] :is(.exO8OG_confirmation,.fsFOfq_confirmation) { display:flex; flex-wrap:wrap; gap:10px; padding:14px; border:1px solid var(--dsw-alias-state-error-primary); border-radius:10px; background:var(--dsw-alias-bg-layer-1); }
[data-roy-relay-settings] :is(.exO8OG_confirmationTitle,.fsFOfq_confirmationTitle) { width:100%; font-weight:600; font-size:13px; }
[data-roy-relay-settings] :is(.exO8OG_confirmation,.fsFOfq_confirmation) > p { flex-basis:100%; }
[data-roy-relay-settings] .fsFOfq_content { display:flex; flex-wrap:wrap; align-items:center; gap:10px; }
[data-roy-relay-settings] .fsFOfq_content > p { width:100%; }
[data-roy-relay-settings] .fsFOfq_account { display:flex; flex-direction:column; gap:14px; padding:14px 16px; border:1px solid var(--dsw-alias-border-l2); border-radius:10px; }
[data-roy-relay-settings] .fsFOfq_accountHeader { display:flex; gap:9px; align-items:center; }
[data-roy-relay-settings] .fsFOfq_statusDot { flex:none; width:8px; height:8px; border-radius:50%; background:var(--dsw-alias-state-success-primary); }
[data-roy-relay-settings] .fsFOfq_accountSummary { font-size:15px; font-weight:500; }
[data-roy-relay-settings] .fsFOfq_accountActive { color:var(--dsw-alias-label-secondary); font-size:12px; }
[data-roy-relay-settings] .fsFOfq_code { display:inline-block; padding:8px 12px; border-radius:8px; background:var(--dsw-alias-bg-layer-2); font-size:16px; letter-spacing:2px; }
[data-roy-relay-settings] .roy_network_results { list-style:none; padding:0; margin:0; display:flex; flex-direction:column; gap:8px; }
[data-roy-relay-settings] .roy_network_result { display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:12px; min-height:64px; padding:10px 12px; border:1px solid var(--dsw-alias-border-l2); border-radius:10px; }
[data-roy-relay-settings] .roy_network_resultText { min-width:0; flex:1 1 160px; }
[data-roy-relay-settings] .roy-relay-quota { display:flex; flex-direction:column; gap:18px; padding-top:2px; }
[data-roy-relay-settings] .roy-relay-quota-window { display:flex; flex-direction:column; gap:8px; }
[data-roy-relay-settings] .roy-relay-quota-label { display:flex; justify-content:space-between; flex-wrap:wrap; gap:12px; color:var(--dsw-alias-label-secondary); font-size:13px; line-height:20px; }
[data-roy-relay-settings] .roy-relay-quota progress { appearance:none; display:block; width:100%; height:8px; border:0; border-radius:999px; overflow:hidden; background:var(--dsw-alias-bg-layer-2); color:var(--dsw-alias-brand-primary); }
[data-roy-relay-settings] .roy-relay-quota progress::-webkit-progress-bar { border-radius:999px; background:var(--dsw-alias-bg-layer-2); }
[data-roy-relay-settings] .roy-relay-quota progress::-webkit-progress-value { border-radius:999px; background:var(--dsw-alias-brand-primary); }
[data-roy-relay-settings] .roy-relay-quota progress::-moz-progress-bar { border-radius:999px; background:var(--dsw-alias-brand-primary); }
[data-roy-relay-settings] .roy-relay-quota small { color:var(--dsw-alias-label-secondary); font-size:11px; line-height:16px; }
@media (max-width:520px) { [data-roy-relay-settings] .roy-relay-tabs { grid-template-columns:repeat(2,minmax(0,1fr)); } [data-roy-relay-settings] .roy-relay-tab { padding:8px 10px; } }
@media (pointer:coarse) { [data-roy-relay-settings] button { min-height:44px; } }
`

export function RelaySettingsStyles() {
  return <style data-roy-relay-settings-styles="roy.40">{styles}</style>
}
