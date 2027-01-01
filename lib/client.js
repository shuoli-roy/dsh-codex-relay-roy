window.__ModuleLoader__.load({id:'dsh-codex-relay',factory:(require)=>{var module={exports:{}};var exports=module.exports;
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.ts
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  applyRuntimeSettings: () => applyRuntimeSettings,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);
var React2 = __toESM(require("react"), 1);

// github-updater.js
function createGithubUpdaterToolkit(React3) {
  "use strict";
  const OWNER = "shuoli-roy";
  const CACHE_TTL = 60 * 60 * 1e3;
  const CHECK_TIMEOUT_MS = 12e3;
  const VERSION_RE = /^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/;
  const COMMIT_RE = /^[0-9a-f]{40}$/i;
  const REPO_RE = /^[A-Za-z0-9_.-]+$/;
  const STEP_ORDER = ["checking", "removing", "installing", "restoring"];
  const STRINGS = {
    en: {
      panelTitle: "Plugin updates",
      subtitle: "Update through DSH\u2019s plugin manager from this repository\u2019s newest GitHub tag.",
      checking: "Checking for updates\u2026",
      checkAgain: "Check again",
      upToDate: "Up to date \xB7 v{version}",
      available: "Update available \xB7 v{version}",
      current: "Current version",
      latest: "Latest release",
      updateTo: "Update to v{version}",
      updating: "Updating to v{version}\u2026",
      note: "DSH briefly disables this plugin, installs the selected release, and restores the previous version if installation fails.",
      updated: "Updated to v{version}.",
      restart: "Installed v{version}. Restart DSH to finish.",
      releases: "Release downloads",
      manual: "One-click updates require a copy installed from a full GitHub commit. This copy was installed another way; use the release downloads or the repository instructions.",
      notInstalled: "DSH does not list this plugin as an installed profile bundle.",
      notUpdatable: "This Git installation is not from the expected repository, so one-click updates are unavailable.",
      network: "Could not reach GitHub to check for updates.",
      rateLimit: "GitHub\u2019s public API rate limit was reached. Try again later or use the release downloads.",
      forbidden: "GitHub refused the update check.",
      repoNotFound: "The GitHub repository could not be found.",
      noTags: "No suitable release tag was found for this repository.",
      invalid: "GitHub returned an unreadable or invalid response.",
      stale: "Showing the last saved check because GitHub could not be reached.",
      checkFailed: "Could not check for updates.",
      updateFailed: "The update did not complete.",
      restored: "The previous version was kept or restored.",
      broken: "The update failed and the previous version could not be restored. Reinstall from a release.",
      unknown: "The update result could not be read. Reopen this plugin page to check the installed version.",
      refused: "DSH refused the update before changing anything.",
      removeFailed: "DSH could not remove the installed version.",
      restoreFailed: "Restoring the previous version failed.",
      detail: "Details: {detail}",
      step_checking: "Checking the target\u2026",
      step_removing: "Removing the installed version\u2026",
      step_installing: "Installing v{version}\u2026",
      step_restoring: "Restoring the previous version\u2026",
      loadFailed: "Could not read the installed plugin list.",
      availableManual: "A newer release exists, but this installation must be updated manually."
    },
    zh: {
      panelTitle: "\u63D2\u4EF6\u66F4\u65B0",
      subtitle: "\u901A\u8FC7 DSH \u63D2\u4EF6\u7BA1\u7406\u5668\uFF0C\u4ECE\u672C\u4ED3\u5E93\u6700\u65B0\u7684 GitHub \u6807\u7B7E\u66F4\u65B0\u3002",
      checking: "\u6B63\u5728\u68C0\u67E5\u66F4\u65B0\u2026",
      checkAgain: "\u91CD\u65B0\u68C0\u67E5",
      upToDate: "\u5DF2\u662F\u6700\u65B0 \xB7 v{version}",
      available: "\u6709\u53EF\u7528\u66F4\u65B0 \xB7 v{version}",
      current: "\u5F53\u524D\u7248\u672C",
      latest: "\u6700\u65B0\u53D1\u5E03",
      updateTo: "\u66F4\u65B0\u5230 v{version}",
      updating: "\u6B63\u5728\u66F4\u65B0\u5230 v{version}\u2026",
      note: "DSH \u4F1A\u77ED\u6682\u505C\u7528\u6B64\u63D2\u4EF6\u3001\u5B89\u88C5\u6240\u9009\u53D1\u5E03\uFF0C\u5E76\u5728\u5B89\u88C5\u5931\u8D25\u65F6\u6062\u590D\u65E7\u7248\u672C\u3002",
      updated: "\u5DF2\u66F4\u65B0\u5230 v{version}\u3002",
      restart: "\u5DF2\u5B89\u88C5 v{version}\u3002\u8BF7\u91CD\u542F DSH \u5B8C\u6210\u66F4\u65B0\u3002",
      releases: "\u53D1\u5E03\u4E0B\u8F7D",
      manual: "\u4E00\u952E\u66F4\u65B0\u8981\u6C42\u63D2\u4EF6\u901A\u8FC7\u5B8C\u6574\u7684 GitHub \u63D0\u4EA4\u5B89\u88C5\u3002\u5F53\u524D\u526F\u672C\u4F7F\u7528\u4E86\u5176\u4ED6\u5B89\u88C5\u65B9\u5F0F\uFF0C\u8BF7\u4F7F\u7528\u53D1\u5E03\u4E0B\u8F7D\u6216\u4ED3\u5E93\u5B89\u88C5\u8BF4\u660E\u3002",
      notInstalled: "DSH \u672A\u5C06\u6B64\u63D2\u4EF6\u5217\u4E3A\u5DF2\u5B89\u88C5\u7684\u914D\u7F6E\u5305\u3002",
      notUpdatable: "\u8FD9\u4E2A Git \u5B89\u88C5\u5E76\u975E\u6765\u81EA\u9884\u671F\u7684\u4ED3\u5E93\uFF0C\u65E0\u6CD5\u4E00\u952E\u66F4\u65B0\u3002",
      network: "\u65E0\u6CD5\u8FDE\u63A5 GitHub \u68C0\u67E5\u66F4\u65B0\u3002",
      rateLimit: "\u5DF2\u8FBE\u5230 GitHub \u516C\u5171 API \u901F\u7387\u9650\u5236\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5\u6216\u4F7F\u7528\u53D1\u5E03\u4E0B\u8F7D\u3002",
      forbidden: "GitHub \u62D2\u7EDD\u4E86\u66F4\u65B0\u68C0\u67E5\u3002",
      repoNotFound: "\u627E\u4E0D\u5230 GitHub \u4ED3\u5E93\u3002",
      noTags: "\u6B64\u4ED3\u5E93\u4E2D\u6CA1\u6709\u627E\u5230\u5408\u9002\u7684\u53D1\u5E03\u6807\u7B7E\u3002",
      invalid: "GitHub \u8FD4\u56DE\u4E86\u65E0\u6CD5\u8BFB\u53D6\u6216\u65E0\u6548\u7684\u54CD\u5E94\u3002",
      stale: "\u65E0\u6CD5\u8FDE\u63A5 GitHub\uFF0C\u6B63\u5728\u663E\u793A\u4E0A\u6B21\u4FDD\u5B58\u7684\u68C0\u67E5\u7ED3\u679C\u3002",
      checkFailed: "\u65E0\u6CD5\u68C0\u67E5\u66F4\u65B0\u3002",
      updateFailed: "\u66F4\u65B0\u672A\u5B8C\u6210\u3002",
      restored: "\u5DF2\u4FDD\u7559\u6216\u6062\u590D\u4E4B\u524D\u7684\u7248\u672C\u3002",
      broken: "\u66F4\u65B0\u5931\u8D25\uFF0C\u4E14\u65E0\u6CD5\u6062\u590D\u4E4B\u524D\u7684\u7248\u672C\u3002\u8BF7\u4ECE\u53D1\u5E03\u5305\u91CD\u65B0\u5B89\u88C5\u3002",
      unknown: "\u65E0\u6CD5\u8BFB\u53D6\u66F4\u65B0\u7ED3\u679C\u3002\u8BF7\u91CD\u65B0\u6253\u5F00\u6B64\u63D2\u4EF6\u9875\u68C0\u67E5\u5DF2\u5B89\u88C5\u7248\u672C\u3002",
      refused: "DSH \u5728\u505A\u51FA\u4EFB\u4F55\u4FEE\u6539\u524D\u62D2\u7EDD\u4E86\u66F4\u65B0\u3002",
      removeFailed: "DSH \u65E0\u6CD5\u79FB\u9664\u5DF2\u5B89\u88C5\u7684\u7248\u672C\u3002",
      restoreFailed: "\u6062\u590D\u4E4B\u524D\u7684\u7248\u672C\u5931\u8D25\u3002",
      detail: "\u8BE6\u60C5\uFF1A{detail}",
      step_checking: "\u6B63\u5728\u68C0\u67E5\u76EE\u6807\u2026",
      step_removing: "\u6B63\u5728\u79FB\u9664\u5DF2\u5B89\u88C5\u7248\u672C\u2026",
      step_installing: "\u6B63\u5728\u5B89\u88C5 v{version}\u2026",
      step_restoring: "\u6B63\u5728\u6062\u590D\u4E4B\u524D\u7684\u7248\u672C\u2026",
      loadFailed: "\u65E0\u6CD5\u8BFB\u53D6\u5DF2\u5B89\u88C5\u63D2\u4EF6\u5217\u8868\u3002",
      availableManual: "\u5B58\u5728\u8F83\u65B0\u7684\u53D1\u5E03\uFF0C\u4F46\u6B64\u5B89\u88C5\u9700\u8981\u624B\u52A8\u66F4\u65B0\u3002"
    },
    ja: {
      panelTitle: "\u30D7\u30E9\u30B0\u30A4\u30F3\u306E\u66F4\u65B0",
      subtitle: "DSH \u306E\u30D7\u30E9\u30B0\u30A4\u30F3\u30DE\u30CD\u30FC\u30B8\u30E3\u30FC\u3092\u4F7F\u3044\u3001\u3053\u306E\u30EA\u30DD\u30B8\u30C8\u30EA\u306E\u6700\u65B0 GitHub \u30BF\u30B0\u304B\u3089\u66F4\u65B0\u3057\u307E\u3059\u3002",
      checking: "\u66F4\u65B0\u3092\u78BA\u8A8D\u3057\u3066\u3044\u307E\u3059\u2026",
      checkAgain: "\u518D\u78BA\u8A8D",
      upToDate: "\u6700\u65B0\u3067\u3059 \xB7 v{version}",
      available: "\u66F4\u65B0\u304C\u3042\u308A\u307E\u3059 \xB7 v{version}",
      current: "\u73FE\u5728\u306E\u30D0\u30FC\u30B8\u30E7\u30F3",
      latest: "\u6700\u65B0\u30EA\u30EA\u30FC\u30B9",
      updateTo: "v{version} \u306B\u66F4\u65B0",
      updating: "v{version} \u306B\u66F4\u65B0\u3057\u3066\u3044\u307E\u3059\u2026",
      note: "DSH \u306F\u3053\u306E\u30D7\u30E9\u30B0\u30A4\u30F3\u3092\u4E00\u6642\u7684\u306B\u7121\u52B9\u306B\u3057\u3001\u9078\u629E\u3057\u305F\u30EA\u30EA\u30FC\u30B9\u3092\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u3057\u307E\u3059\u3002\u5931\u6557\u3057\u305F\u5834\u5408\u306F\u4EE5\u524D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u3092\u5FA9\u5143\u3057\u307E\u3059\u3002",
      updated: "v{version} \u306B\u66F4\u65B0\u3057\u307E\u3057\u305F\u3002",
      restart: "v{version} \u3092\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u3057\u307E\u3057\u305F\u3002\u5B8C\u4E86\u3059\u308B\u306B\u306F DSH \u3092\u518D\u8D77\u52D5\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
      releases: "\u30EA\u30EA\u30FC\u30B9\u3092\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9",
      manual: "\u30EF\u30F3\u30AF\u30EA\u30C3\u30AF\u66F4\u65B0\u306B\u306F\u3001\u5B8C\u5168\u306A GitHub \u30B3\u30DF\u30C3\u30C8\u304B\u3089\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u3055\u308C\u305F\u30B3\u30D4\u30FC\u304C\u5FC5\u8981\u3067\u3059\u3002\u3053\u306E\u30B3\u30D4\u30FC\u306F\u5225\u306E\u65B9\u6CD5\u3067\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u3055\u308C\u3066\u3044\u307E\u3059\u3002\u30EA\u30EA\u30FC\u30B9\u307E\u305F\u306F\u30EA\u30DD\u30B8\u30C8\u30EA\u306E\u624B\u9806\u3092\u4F7F\u7528\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
      notInstalled: "DSH \u306F\u3053\u306E\u30D7\u30E9\u30B0\u30A4\u30F3\u3092\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u6E08\u307F\u30D7\u30ED\u30D5\u30A1\u30A4\u30EB\u30D0\u30F3\u30C9\u30EB\u3068\u3057\u3066\u4E00\u89A7\u306B\u8868\u793A\u3057\u3066\u3044\u307E\u305B\u3093\u3002",
      notUpdatable: "\u3053\u306E Git \u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u306F\u60F3\u5B9A\u3055\u308C\u305F\u30EA\u30DD\u30B8\u30C8\u30EA\u7531\u6765\u3067\u306F\u306A\u3044\u305F\u3081\u3001\u30EF\u30F3\u30AF\u30EA\u30C3\u30AF\u66F4\u65B0\u306F\u5229\u7528\u3067\u304D\u307E\u305B\u3093\u3002",
      network: "GitHub \u306B\u63A5\u7D9A\u3057\u3066\u66F4\u65B0\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002",
      rateLimit: "GitHub \u306E\u30D1\u30D6\u30EA\u30C3\u30AF API \u306E\u30EC\u30FC\u30C8\u5236\u9650\u306B\u9054\u3057\u307E\u3057\u305F\u3002\u5F8C\u3067\u3082\u3046\u4E00\u5EA6\u8A66\u3059\u304B\u3001\u30EA\u30EA\u30FC\u30B9\u3092\u30C0\u30A6\u30F3\u30ED\u30FC\u30C9\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
      forbidden: "GitHub \u304C\u66F4\u65B0\u78BA\u8A8D\u3092\u62D2\u5426\u3057\u307E\u3057\u305F\u3002",
      repoNotFound: "GitHub \u30EA\u30DD\u30B8\u30C8\u30EA\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3002",
      noTags: "\u3053\u306E\u30EA\u30DD\u30B8\u30C8\u30EA\u306B\u9069\u5207\u306A\u30EA\u30EA\u30FC\u30B9\u30BF\u30B0\u304C\u898B\u3064\u304B\u308A\u307E\u305B\u3093\u3002",
      invalid: "GitHub \u304B\u3089\u8AAD\u307F\u53D6\u308C\u306A\u3044\u3001\u307E\u305F\u306F\u7121\u52B9\u306A\u5FDC\u7B54\u304C\u8FD4\u308A\u307E\u3057\u305F\u3002",
      stale: "GitHub \u306B\u63A5\u7D9A\u3067\u304D\u306A\u3044\u305F\u3081\u3001\u6700\u5F8C\u306B\u4FDD\u5B58\u3057\u305F\u78BA\u8A8D\u7D50\u679C\u3092\u8868\u793A\u3057\u3066\u3044\u307E\u3059\u3002",
      checkFailed: "\u66F4\u65B0\u3092\u78BA\u8A8D\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002",
      updateFailed: "\u66F4\u65B0\u304C\u5B8C\u4E86\u3057\u307E\u305B\u3093\u3067\u3057\u305F\u3002",
      restored: "\u4EE5\u524D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u304C\u4FDD\u6301\u307E\u305F\u306F\u5FA9\u5143\u3055\u308C\u307E\u3057\u305F\u3002",
      broken: "\u66F4\u65B0\u306B\u5931\u6557\u3057\u3001\u4EE5\u524D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u3082\u5FA9\u5143\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u30EA\u30EA\u30FC\u30B9\u304B\u3089\u518D\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
      unknown: "\u66F4\u65B0\u7D50\u679C\u3092\u8AAD\u307F\u53D6\u308C\u307E\u305B\u3093\u3067\u3057\u305F\u3002\u3053\u306E\u30D7\u30E9\u30B0\u30A4\u30F3\u30DA\u30FC\u30B8\u3092\u958B\u304D\u76F4\u3057\u3066\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u6E08\u307F\u30D0\u30FC\u30B8\u30E7\u30F3\u3092\u78BA\u8A8D\u3057\u3066\u304F\u3060\u3055\u3044\u3002",
      refused: "DSH \u306F\u5909\u66F4\u524D\u306B\u66F4\u65B0\u3092\u62D2\u5426\u3057\u307E\u3057\u305F\u3002",
      removeFailed: "DSH \u306F\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u6E08\u307F\u30D0\u30FC\u30B8\u30E7\u30F3\u3092\u524A\u9664\u3067\u304D\u307E\u305B\u3093\u3067\u3057\u305F\u3002",
      restoreFailed: "\u4EE5\u524D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u306E\u5FA9\u5143\u306B\u5931\u6557\u3057\u307E\u3057\u305F\u3002",
      detail: "\u8A73\u7D30: {detail}",
      step_checking: "\u5BFE\u8C61\u3092\u78BA\u8A8D\u3057\u3066\u3044\u307E\u3059\u2026",
      step_removing: "\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u6E08\u307F\u30D0\u30FC\u30B8\u30E7\u30F3\u3092\u524A\u9664\u3057\u3066\u3044\u307E\u3059\u2026",
      step_installing: "v{version} \u3092\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u3057\u3066\u3044\u307E\u3059\u2026",
      step_restoring: "\u4EE5\u524D\u306E\u30D0\u30FC\u30B8\u30E7\u30F3\u3092\u5FA9\u5143\u3057\u3066\u3044\u307E\u3059\u2026",
      loadFailed: "\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u6E08\u307F\u30D7\u30E9\u30B0\u30A4\u30F3\u4E00\u89A7\u3092\u8AAD\u307F\u53D6\u308C\u307E\u305B\u3093\u3067\u3057\u305F\u3002",
      availableManual: "\u65B0\u3057\u3044\u30EA\u30EA\u30FC\u30B9\u304C\u3042\u308A\u307E\u3059\u304C\u3001\u3053\u306E\u30A4\u30F3\u30B9\u30C8\u30FC\u30EB\u306F\u624B\u52D5\u3067\u66F4\u65B0\u3059\u308B\u5FC5\u8981\u304C\u3042\u308A\u307E\u3059\u3002"
    },
    de: {
      panelTitle: "Plugin-Updates",
      subtitle: "\xDCber den DSH-Plugin-Manager aus dem neuesten GitHub-Tag dieses Repositorys aktualisieren.",
      checking: "Suche nach Updates\u2026",
      checkAgain: "Erneut pr\xFCfen",
      upToDate: "Aktuell \xB7 v{version}",
      available: "Update verf\xFCgbar \xB7 v{version}",
      current: "Aktuelle Version",
      latest: "Neueste Ver\xF6ffentlichung",
      updateTo: "Auf v{version} aktualisieren",
      updating: "Aktualisiere auf v{version}\u2026",
      note: "DSH deaktiviert dieses Plugin kurz, installiert die gew\xE4hlte Ver\xF6ffentlichung und stellt bei einem Fehler die vorherige Version wieder her.",
      updated: "Auf v{version} aktualisiert.",
      restart: "v{version} installiert. DSH neu starten, um abzuschlie\xDFen.",
      releases: "Releases herunterladen",
      manual: "Ein-Klick-Updates erfordern eine Installation aus einem vollst\xE4ndigen GitHub-Commit. Diese Kopie wurde anders installiert; nutze die Release-Downloads oder die Repository-Anleitung.",
      notInstalled: "DSH f\xFChrt dieses Plugin nicht als installiertes Profil-Bundle auf.",
      notUpdatable: "Diese Git-Installation stammt nicht aus dem erwarteten Repository; Ein-Klick-Updates sind daher nicht verf\xFCgbar.",
      network: "GitHub konnte zur Update-Pr\xFCfung nicht erreicht werden.",
      rateLimit: "Das \xF6ffentliche GitHub-API-Limit wurde erreicht. Versuche es sp\xE4ter erneut oder nutze die Release-Downloads.",
      forbidden: "GitHub hat die Update-Pr\xFCfung abgelehnt.",
      repoNotFound: "Das GitHub-Repository wurde nicht gefunden.",
      noTags: "F\xFCr dieses Repository wurde kein geeigneter Release-Tag gefunden.",
      invalid: "GitHub lieferte eine unlesbare oder ung\xFCltige Antwort.",
      stale: "Letzte gespeicherte Pr\xFCfung wird angezeigt, weil GitHub nicht erreichbar war.",
      checkFailed: "Updates konnten nicht gepr\xFCft werden.",
      updateFailed: "Das Update wurde nicht abgeschlossen.",
      restored: "Die vorherige Version wurde beibehalten oder wiederhergestellt.",
      broken: "Das Update ist fehlgeschlagen und die vorherige Version konnte nicht wiederhergestellt werden. Neu aus einem Release installieren.",
      unknown: "Das Update-Ergebnis konnte nicht gelesen werden. \xD6ffne diese Plugin-Seite erneut, um die installierte Version zu pr\xFCfen.",
      refused: "DSH hat das Update vor jeder \xC4nderung abgelehnt.",
      removeFailed: "DSH konnte die installierte Version nicht entfernen.",
      restoreFailed: "Die Wiederherstellung der vorherigen Version ist fehlgeschlagen.",
      detail: "Details: {detail}",
      step_checking: "Ziel wird gepr\xFCft\u2026",
      step_removing: "Installierte Version wird entfernt\u2026",
      step_installing: "v{version} wird installiert\u2026",
      step_restoring: "Vorherige Version wird wiederhergestellt\u2026",
      loadFailed: "Die installierte Plugin-Liste konnte nicht gelesen werden.",
      availableManual: "Eine neuere Ver\xF6ffentlichung existiert, aber diese Installation muss manuell aktualisiert werden."
    },
    es: {
      panelTitle: "Actualizaciones del complemento",
      subtitle: "Actualiza mediante el gestor de complementos de DSH desde la etiqueta de GitHub m\xE1s reciente de este repositorio.",
      checking: "Buscando actualizaciones\u2026",
      checkAgain: "Volver a comprobar",
      upToDate: "Actualizado \xB7 v{version}",
      available: "Actualizaci\xF3n disponible \xB7 v{version}",
      current: "Versi\xF3n actual",
      latest: "\xDAltima versi\xF3n",
      updateTo: "Actualizar a v{version}",
      updating: "Actualizando a v{version}\u2026",
      note: "DSH desactiva brevemente este complemento, instala la versi\xF3n seleccionada y restaura la versi\xF3n anterior si falla la instalaci\xF3n.",
      updated: "Actualizado a v{version}.",
      restart: "v{version} instalada. Reinicia DSH para terminar.",
      releases: "Descargar versiones",
      manual: "La actualizaci\xF3n en un clic requiere una copia instalada desde un commit completo de GitHub. Esta copia se instal\xF3 de otra forma; usa las descargas de versiones o las instrucciones del repositorio.",
      notInstalled: "DSH no muestra este complemento como un paquete de perfil instalado.",
      notUpdatable: "Esta instalaci\xF3n de Git no procede del repositorio esperado, por lo que no est\xE1 disponible la actualizaci\xF3n en un clic.",
      network: "No se pudo conectar con GitHub para comprobar actualizaciones.",
      rateLimit: "Se alcanz\xF3 el l\xEDmite de la API p\xFAblica de GitHub. Int\xE9ntalo m\xE1s tarde o usa las descargas de versiones.",
      forbidden: "GitHub rechaz\xF3 la comprobaci\xF3n de actualizaciones.",
      repoNotFound: "No se encontr\xF3 el repositorio de GitHub.",
      noTags: "No se encontr\xF3 una etiqueta de versi\xF3n adecuada en este repositorio.",
      invalid: "GitHub devolvi\xF3 una respuesta ilegible o no v\xE1lida.",
      stale: "Se muestra la \xFAltima comprobaci\xF3n guardada porque no se pudo conectar con GitHub.",
      checkFailed: "No se pudieron comprobar las actualizaciones.",
      updateFailed: "La actualizaci\xF3n no se complet\xF3.",
      restored: "Se conserv\xF3 o restaur\xF3 la versi\xF3n anterior.",
      broken: "La actualizaci\xF3n fall\xF3 y no se pudo restaurar la versi\xF3n anterior. Vuelve a instalar desde una versi\xF3n publicada.",
      unknown: "No se pudo leer el resultado de la actualizaci\xF3n. Vuelve a abrir esta p\xE1gina del complemento para comprobar la versi\xF3n instalada.",
      refused: "DSH rechaz\xF3 la actualizaci\xF3n antes de realizar cambios.",
      removeFailed: "DSH no pudo eliminar la versi\xF3n instalada.",
      restoreFailed: "No se pudo restaurar la versi\xF3n anterior.",
      detail: "Detalles: {detail}",
      step_checking: "Comprobando el destino\u2026",
      step_removing: "Eliminando la versi\xF3n instalada\u2026",
      step_installing: "Instalando v{version}\u2026",
      step_restoring: "Restaurando la versi\xF3n anterior\u2026",
      loadFailed: "No se pudo leer la lista de complementos instalados.",
      availableManual: "Hay una versi\xF3n m\xE1s reciente, pero esta instalaci\xF3n debe actualizarse manualmente."
    },
    fr: {
      panelTitle: "Mises \xE0 jour du plugin",
      subtitle: "Mettez \xE0 jour via le gestionnaire de plugins DSH depuis le dernier tag GitHub de ce d\xE9p\xF4t.",
      checking: "Recherche de mises \xE0 jour\u2026",
      checkAgain: "V\xE9rifier \xE0 nouveau",
      upToDate: "\xC0 jour \xB7 v{version}",
      available: "Mise \xE0 jour disponible \xB7 v{version}",
      current: "Version actuelle",
      latest: "Derni\xE8re version",
      updateTo: "Mettre \xE0 jour vers v{version}",
      updating: "Mise \xE0 jour vers v{version}\u2026",
      note: "DSH d\xE9sactive bri\xE8vement ce plugin, installe la version choisie et restaure la version pr\xE9c\xE9dente en cas d\u2019\xE9chec.",
      updated: "Mis \xE0 jour vers v{version}.",
      restart: "v{version} install\xE9e. Red\xE9marrez DSH pour terminer.",
      releases: "T\xE9l\xE9chargements des versions",
      manual: "La mise \xE0 jour en un clic exige une copie install\xE9e depuis un commit GitHub complet. Cette copie a \xE9t\xE9 install\xE9e autrement ; utilisez les t\xE9l\xE9chargements ou les instructions du d\xE9p\xF4t.",
      notInstalled: "DSH ne r\xE9pertorie pas ce plugin comme un bundle de profil install\xE9.",
      notUpdatable: "Cette installation Git ne provient pas du d\xE9p\xF4t attendu ; la mise \xE0 jour en un clic est indisponible.",
      network: "Impossible de joindre GitHub pour v\xE9rifier les mises \xE0 jour.",
      rateLimit: "La limite de l\u2019API publique GitHub est atteinte. R\xE9essayez plus tard ou utilisez les t\xE9l\xE9chargements.",
      forbidden: "GitHub a refus\xE9 la v\xE9rification des mises \xE0 jour.",
      repoNotFound: "Le d\xE9p\xF4t GitHub est introuvable.",
      noTags: "Aucun tag de version appropri\xE9 n\u2019a \xE9t\xE9 trouv\xE9 dans ce d\xE9p\xF4t.",
      invalid: "GitHub a renvoy\xE9 une r\xE9ponse illisible ou invalide.",
      stale: "Affichage de la derni\xE8re v\xE9rification enregistr\xE9e, GitHub \xE9tant injoignable.",
      checkFailed: "Impossible de v\xE9rifier les mises \xE0 jour.",
      updateFailed: "La mise \xE0 jour ne s\u2019est pas termin\xE9e.",
      restored: "La version pr\xE9c\xE9dente a \xE9t\xE9 conserv\xE9e ou restaur\xE9e.",
      broken: "La mise \xE0 jour a \xE9chou\xE9 et la version pr\xE9c\xE9dente n\u2019a pas pu \xEAtre restaur\xE9e. R\xE9installez depuis une version publi\xE9e.",
      unknown: "Le r\xE9sultat de la mise \xE0 jour est illisible. Rouvrez cette page du plugin pour v\xE9rifier la version install\xE9e.",
      refused: "DSH a refus\xE9 la mise \xE0 jour avant toute modification.",
      removeFailed: "DSH n\u2019a pas pu supprimer la version install\xE9e.",
      restoreFailed: "La restauration de la version pr\xE9c\xE9dente a \xE9chou\xE9.",
      detail: "D\xE9tails : {detail}",
      step_checking: "V\xE9rification de la cible\u2026",
      step_removing: "Suppression de la version install\xE9e\u2026",
      step_installing: "Installation de v{version}\u2026",
      step_restoring: "Restauration de la version pr\xE9c\xE9dente\u2026",
      loadFailed: "Impossible de lire la liste des plugins install\xE9s.",
      availableManual: "Une version plus r\xE9cente existe, mais cette installation doit \xEAtre mise \xE0 jour manuellement."
    },
    pt: {
      panelTitle: "Atualiza\xE7\xF5es do plug-in",
      subtitle: "Atualize pelo gerenciador de plugins do DSH a partir da tag GitHub mais recente deste reposit\xF3rio.",
      checking: "Verificando atualiza\xE7\xF5es\u2026",
      checkAgain: "Verificar novamente",
      upToDate: "Atualizado \xB7 v{version}",
      available: "Atualiza\xE7\xE3o dispon\xEDvel \xB7 v{version}",
      current: "Vers\xE3o atual",
      latest: "\xDAltima vers\xE3o",
      updateTo: "Atualizar para v{version}",
      updating: "Atualizando para v{version}\u2026",
      note: "O DSH desativa brevemente este plug-in, instala a vers\xE3o selecionada e restaura a vers\xE3o anterior se a instala\xE7\xE3o falhar.",
      updated: "Atualizado para v{version}.",
      restart: "v{version} instalada. Reinicie o DSH para concluir.",
      releases: "Baixar vers\xF5es",
      manual: "A atualiza\xE7\xE3o com um clique exige uma c\xF3pia instalada a partir de um commit completo do GitHub. Esta c\xF3pia foi instalada de outra forma; use os downloads ou as instru\xE7\xF5es do reposit\xF3rio.",
      notInstalled: "O DSH n\xE3o lista este plug-in como um pacote de perfil instalado.",
      notUpdatable: "Esta instala\xE7\xE3o Git n\xE3o \xE9 do reposit\xF3rio esperado, portanto a atualiza\xE7\xE3o com um clique n\xE3o est\xE1 dispon\xEDvel.",
      network: "N\xE3o foi poss\xEDvel acessar o GitHub para verificar atualiza\xE7\xF5es.",
      rateLimit: "O limite da API p\xFAblica do GitHub foi atingido. Tente novamente mais tarde ou use os downloads das vers\xF5es.",
      forbidden: "O GitHub recusou a verifica\xE7\xE3o de atualiza\xE7\xF5es.",
      repoNotFound: "O reposit\xF3rio GitHub n\xE3o foi encontrado.",
      noTags: "N\xE3o foi encontrada uma tag de vers\xE3o adequada neste reposit\xF3rio.",
      invalid: "O GitHub retornou uma resposta ileg\xEDvel ou inv\xE1lida.",
      stale: "Mostrando a \xFAltima verifica\xE7\xE3o salva porque o GitHub n\xE3o p\xF4de ser acessado.",
      checkFailed: "N\xE3o foi poss\xEDvel verificar atualiza\xE7\xF5es.",
      updateFailed: "A atualiza\xE7\xE3o n\xE3o foi conclu\xEDda.",
      restored: "A vers\xE3o anterior foi mantida ou restaurada.",
      broken: "A atualiza\xE7\xE3o falhou e a vers\xE3o anterior n\xE3o p\xF4de ser restaurada. Reinstale a partir de uma vers\xE3o publicada.",
      unknown: "N\xE3o foi poss\xEDvel ler o resultado da atualiza\xE7\xE3o. Reabra esta p\xE1gina do plug-in para verificar a vers\xE3o instalada.",
      refused: "O DSH recusou a atualiza\xE7\xE3o antes de fazer qualquer altera\xE7\xE3o.",
      removeFailed: "O DSH n\xE3o conseguiu remover a vers\xE3o instalada.",
      restoreFailed: "N\xE3o foi poss\xEDvel restaurar a vers\xE3o anterior.",
      detail: "Detalhes: {detail}",
      step_checking: "Verificando o destino\u2026",
      step_removing: "Removendo a vers\xE3o instalada\u2026",
      step_installing: "Instalando v{version}\u2026",
      step_restoring: "Restaurando a vers\xE3o anterior\u2026",
      loadFailed: "N\xE3o foi poss\xEDvel ler a lista de plugins instalados.",
      availableManual: "Existe uma vers\xE3o mais recente, mas esta instala\xE7\xE3o precisa ser atualizada manualmente."
    },
    ru: {
      panelTitle: "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u043F\u043B\u0430\u0433\u0438\u043D\u0430",
      subtitle: "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0447\u0435\u0440\u0435\u0437 \u043C\u0435\u043D\u0435\u0434\u0436\u0435\u0440 \u043F\u043B\u0430\u0433\u0438\u043D\u043E\u0432 DSH \u0438\u0437 \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0435\u0433\u043E \u0442\u0435\u0433\u0430 GitHub \u044D\u0442\u043E\u0433\u043E \u0440\u0435\u043F\u043E\u0437\u0438\u0442\u043E\u0440\u0438\u044F.",
      checking: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0439\u2026",
      checkAgain: "\u041F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u0441\u043D\u043E\u0432\u0430",
      upToDate: "\u0410\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F \xB7 v{version}",
      available: "\u0414\u043E\u0441\u0442\u0443\u043F\u043D\u043E \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \xB7 v{version}",
      current: "\u0422\u0435\u043A\u0443\u0449\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F",
      latest: "\u041F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u0432\u044B\u043F\u0443\u0441\u043A",
      updateTo: "\u041E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0434\u043E v{version}",
      updating: "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0434\u043E v{version}\u2026",
      note: "DSH \u043D\u0435\u043D\u0430\u0434\u043E\u043B\u0433\u043E \u043E\u0442\u043A\u043B\u044E\u0447\u0430\u0435\u0442 \u043F\u043B\u0430\u0433\u0438\u043D, \u0443\u0441\u0442\u0430\u043D\u0430\u0432\u043B\u0438\u0432\u0430\u0435\u0442 \u0432\u044B\u0431\u0440\u0430\u043D\u043D\u044B\u0439 \u0432\u044B\u043F\u0443\u0441\u043A \u0438 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u0430\u0432\u043B\u0438\u0432\u0430\u0435\u0442 \u043F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E, \u0435\u0441\u043B\u0438 \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430 \u043D\u0435 \u0443\u0434\u0430\u043B\u0430\u0441\u044C.",
      updated: "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043E \u0434\u043E v{version}.",
      restart: "\u0423\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430 \u0432\u0435\u0440\u0441\u0438\u044F v{version}. \u041F\u0435\u0440\u0435\u0437\u0430\u043F\u0443\u0441\u0442\u0438\u0442\u0435 DSH, \u0447\u0442\u043E\u0431\u044B \u0437\u0430\u0432\u0435\u0440\u0448\u0438\u0442\u044C \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435.",
      releases: "\u0421\u043A\u0430\u0447\u0430\u0442\u044C \u0432\u044B\u043F\u0443\u0441\u043A\u0438",
      manual: "\u0414\u043B\u044F \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F \u0432 \u043E\u0434\u0438\u043D \u043A\u043B\u0438\u043A \u0442\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u043A\u043E\u043F\u0438\u044F, \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043D\u0430\u044F \u0438\u0437 \u043F\u043E\u043B\u043D\u043E\u0433\u043E \u043A\u043E\u043C\u043C\u0438\u0442\u0430 GitHub. \u042D\u0442\u0430 \u043A\u043E\u043F\u0438\u044F \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430 \u0438\u043D\u0430\u0447\u0435; \u0438\u0441\u043F\u043E\u043B\u044C\u0437\u0443\u0439\u0442\u0435 \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0438 \u0432\u044B\u043F\u0443\u0441\u043A\u043E\u0432 \u0438\u043B\u0438 \u0438\u043D\u0441\u0442\u0440\u0443\u043A\u0446\u0438\u0438 \u0440\u0435\u043F\u043E\u0437\u0438\u0442\u043E\u0440\u0438\u044F.",
      notInstalled: "DSH \u043D\u0435 \u043F\u043E\u043A\u0430\u0437\u044B\u0432\u0430\u0435\u0442 \u044D\u0442\u043E\u0442 \u043F\u043B\u0430\u0433\u0438\u043D \u043A\u0430\u043A \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043D\u044B\u0439 \u043F\u0430\u043A\u0435\u0442 \u043F\u0440\u043E\u0444\u0438\u043B\u044F.",
      notUpdatable: "\u042D\u0442\u0430 Git-\u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430 \u043D\u0435 \u043E\u0442\u043D\u043E\u0441\u0438\u0442\u0441\u044F \u043A \u043E\u0436\u0438\u0434\u0430\u0435\u043C\u043E\u043C\u0443 \u0440\u0435\u043F\u043E\u0437\u0438\u0442\u043E\u0440\u0438\u044E, \u043F\u043E\u044D\u0442\u043E\u043C\u0443 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0432 \u043E\u0434\u0438\u043D \u043A\u043B\u0438\u043A \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E.",
      network: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0441\u0432\u044F\u0437\u0430\u0442\u044C\u0441\u044F \u0441 GitHub \u0434\u043B\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0439.",
      rateLimit: "\u0414\u043E\u0441\u0442\u0438\u0433\u043D\u0443\u0442 \u043B\u0438\u043C\u0438\u0442 \u043F\u0443\u0431\u043B\u0438\u0447\u043D\u043E\u0433\u043E API GitHub. \u041F\u043E\u0432\u0442\u043E\u0440\u0438\u0442\u0435 \u043F\u043E\u0437\u0436\u0435 \u0438\u043B\u0438 \u0441\u043A\u0430\u0447\u0430\u0439\u0442\u0435 \u0432\u044B\u043F\u0443\u0441\u043A \u0432\u0440\u0443\u0447\u043D\u0443\u044E.",
      forbidden: "GitHub \u043E\u0442\u043A\u043B\u043E\u043D\u0438\u043B \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0443 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0439.",
      repoNotFound: "\u0420\u0435\u043F\u043E\u0437\u0438\u0442\u043E\u0440\u0438\u0439 GitHub \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D.",
      noTags: "\u0412 \u0440\u0435\u043F\u043E\u0437\u0438\u0442\u043E\u0440\u0438\u0438 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D \u043F\u043E\u0434\u0445\u043E\u0434\u044F\u0449\u0438\u0439 \u0442\u0435\u0433 \u0432\u044B\u043F\u0443\u0441\u043A\u0430.",
      invalid: "GitHub \u0432\u0435\u0440\u043D\u0443\u043B \u043D\u0435\u0447\u0438\u0442\u0430\u0435\u043C\u044B\u0439 \u0438\u043B\u0438 \u043D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B\u0439 \u043E\u0442\u0432\u0435\u0442.",
      stale: "\u041F\u043E\u043A\u0430\u0437\u0430\u043D \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0439 \u0441\u043E\u0445\u0440\u0430\u043D\u0451\u043D\u043D\u044B\u0439 \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438, \u0442\u0430\u043A \u043A\u0430\u043A GitHub \u043D\u0435\u0434\u043E\u0441\u0442\u0443\u043F\u0435\u043D.",
      checkFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F.",
      updateFailed: "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u043D\u0435 \u0437\u0430\u0432\u0435\u0440\u0448\u0435\u043D\u043E.",
      restored: "\u041F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0430\u044F \u0432\u0435\u0440\u0441\u0438\u044F \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0430 \u0438\u043B\u0438 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430.",
      broken: "\u041E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C, \u0430 \u043F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u043D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C. \u041F\u0435\u0440\u0435\u0443\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u0435 \u043F\u043B\u0430\u0433\u0438\u043D \u0438\u0437 \u0432\u044B\u043F\u0443\u0441\u043A\u0430.",
      unknown: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044F. \u041E\u0442\u043A\u0440\u043E\u0439\u0442\u0435 \u044D\u0442\u0443 \u0441\u0442\u0440\u0430\u043D\u0438\u0446\u0443 \u043F\u043B\u0430\u0433\u0438\u043D\u0430 \u0441\u043D\u043E\u0432\u0430, \u0447\u0442\u043E\u0431\u044B \u043F\u0440\u043E\u0432\u0435\u0440\u0438\u0442\u044C \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043D\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E.",
      refused: "DSH \u043E\u0442\u043A\u043B\u043E\u043D\u0438\u043B \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0434\u043E \u0432\u043D\u0435\u0441\u0435\u043D\u0438\u044F \u0438\u0437\u043C\u0435\u043D\u0435\u043D\u0438\u0439.",
      removeFailed: "DSH \u043D\u0435 \u0441\u043C\u043E\u0433 \u0443\u0434\u0430\u043B\u0438\u0442\u044C \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043D\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E.",
      restoreFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u0442\u044C \u043F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0443\u044E \u0432\u0435\u0440\u0441\u0438\u044E.",
      detail: "\u041F\u043E\u0434\u0440\u043E\u0431\u043D\u043E\u0441\u0442\u0438: {detail}",
      step_checking: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0446\u0435\u043B\u0438\u2026",
      step_removing: "\u0423\u0434\u0430\u043B\u0435\u043D\u0438\u0435 \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043D\u043E\u0439 \u0432\u0435\u0440\u0441\u0438\u0438\u2026",
      step_installing: "\u0423\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430 v{version}\u2026",
      step_restoring: "\u0412\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u043F\u0440\u0435\u0434\u044B\u0434\u0443\u0449\u0435\u0439 \u0432\u0435\u0440\u0441\u0438\u0438\u2026",
      loadFailed: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u0440\u043E\u0447\u0438\u0442\u0430\u0442\u044C \u0441\u043F\u0438\u0441\u043E\u043A \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043D\u044B\u0445 \u043F\u043B\u0430\u0433\u0438\u043D\u043E\u0432.",
      availableManual: "\u0415\u0441\u0442\u044C \u0431\u043E\u043B\u0435\u0435 \u043D\u043E\u0432\u044B\u0439 \u0432\u044B\u043F\u0443\u0441\u043A, \u043D\u043E \u044D\u0442\u0443 \u0443\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0443 \u043D\u0443\u0436\u043D\u043E \u043E\u0431\u043D\u043E\u0432\u0438\u0442\u044C \u0432\u0440\u0443\u0447\u043D\u0443\u044E."
    }
  };
  function languageFor(localeId) {
    const raw = String(localeId || "en").toLowerCase().split(/[-_]/u)[0];
    return Object.prototype.hasOwnProperty.call(STRINGS, raw) ? raw : "en";
  }
  function translator(localeId) {
    const language = languageFor(localeId);
    const dictionary = STRINGS[language];
    const fallback = STRINGS.en;
    return (key, params) => {
      let template = dictionary[key] ?? fallback[key] ?? key;
      if (params) template = template.replace(/\{(\w+)\}/gu, (match, name) => Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match);
      return template;
    };
  }
  function parseVersion(value) {
    if (typeof value !== "string") return void 0;
    const match = VERSION_RE.exec(value.trim());
    if (!match) return void 0;
    return {
      core: [Number(match[1]), Number(match[2]), Number(match[3])],
      prerelease: match[4] === void 0 ? [] : match[4].split(".")
    };
  }
  function comparePrerelease(left, right) {
    if (left.length === 0 && right.length === 0) return 0;
    if (left.length === 0) return 1;
    if (right.length === 0) return -1;
    for (let i = 0; i < Math.max(left.length, right.length); i += 1) {
      const a = left[i];
      const b = right[i];
      if (a === void 0) return -1;
      if (b === void 0) return 1;
      if (a === b) continue;
      const an = /^\d+$/u.test(a);
      const bn = /^\d+$/u.test(b);
      if (an && bn) return Math.sign(Number(a) - Number(b));
      if (an) return -1;
      if (bn) return 1;
      return a < b ? -1 : 1;
    }
    return 0;
  }
  function compareVersions(left, right) {
    const a = parseVersion(left);
    const b = parseVersion(right);
    if (a === void 0 || b === void 0) return 0;
    for (let i = 0; i < 3; i += 1) {
      if (a.core[i] !== b.core[i]) return Math.sign(a.core[i] - b.core[i]);
    }
    return comparePrerelease(a.prerelease, b.prerelease);
  }
  function tagEntry(entry) {
    if (!entry || typeof entry !== "object") return void 0;
    const name = entry.name;
    const sha = entry.sha ?? entry.commit?.sha;
    if (typeof name !== "string" || typeof sha !== "string" || !COMMIT_RE.test(sha)) return void 0;
    if (!VERSION_RE.test(name)) return void 0;
    const parsed = parseVersion(name);
    if (parsed === void 0 || parsed.prerelease.length > 0) return void 0;
    const version2 = name.replace(/^v/iu, "");
    return { name, version: version2, commit: sha.toLowerCase() };
  }
  function highestStable(tags) {
    let best;
    for (const entry of Array.isArray(tags) ? tags : []) {
      const candidate = tagEntry(entry);
      if (candidate === void 0) continue;
      if (best === void 0 || compareVersions(candidate.version, best.version) > 0) best = candidate;
    }
    return best;
  }
  function selectLatestRelease(tags, installedVersion) {
    const best = highestStable(tags);
    if (best === void 0 || parseVersion(installedVersion) === void 0) return void 0;
    return compareVersions(best.version, installedVersion) > 0 ? best : void 0;
  }
  function buildGitSpec(owner, repo, commit) {
    if (!REPO_RE.test(owner) || !REPO_RE.test(repo)) throw new Error("Invalid GitHub repository");
    if (!COMMIT_RE.test(commit)) throw new Error("Invalid Git commit");
    return `git+https://github.com/${owner}/${repo}.git#${commit.toLowerCase()}`;
  }
  function specFromInstalledSource(source2, owner, repos, commit) {
    if (typeof source2 !== "string" || !COMMIT_RE.test(commit)) return void 0;
    const hashAt = source2.indexOf("#");
    if (hashAt <= 0) return void 0;
    const fragment = source2.slice(hashAt + 1);
    if (!COMMIT_RE.test(fragment)) return void 0;
    let base = source2.slice(0, hashAt).replace(/^git\+/iu, "");
    const candidates = [];
    let match;
    if ((match = /^https?:\/\/(?:[^/@]+@)?([^/]+)\/(.+?)(?:\.git)?\/?$/iu.exec(base)) !== null) {
      candidates.push({ host: match[1], path: match[2] });
    } else if ((match = /^ssh:\/\/(?:[^/@]+@)?([^/]+)\/(.+?)(?:\.git)?\/?$/iu.exec(base)) !== null) {
      candidates.push({ host: match[1], path: match[2] });
    } else if ((match = /^(?:[^@/]+@)?([^:]+):(.+?)(?:\.git)?\/?$/u.exec(base)) !== null) {
      candidates.push({ host: match[1], path: match[2] });
    } else if ((match = /^github:([^/]+)\/(.+?)(?:\.git)?\/?$/iu.exec(base)) !== null) {
      candidates.push({ host: "github.com", path: match[1] + "/" + match[2] });
    }
    for (const candidate of candidates) {
      if (candidate.host.toLowerCase() !== "github.com") continue;
      const parts = candidate.path.replace(/^\/+/u, "").split("/");
      if (parts.length !== 2) continue;
      if (parts[0].toLowerCase() !== owner.toLowerCase()) continue;
      const expected = repos.find((repo) => repo.toLowerCase() === parts[1].toLowerCase());
      if (expected === void 0) continue;
      return `git+https://github.com/${owner}/${expected}.git#${commit.toLowerCase()}`;
    }
    return void 0;
  }
  function failedChange(change) {
    return !change || change.application === "failed" || change.application === "cancelled";
  }
  function changeDetail(change) {
    if (!change || typeof change !== "object") return "";
    const error = change.error && typeof change.error === "object" ? change.error : void 0;
    const code = error && typeof error.code === "string" ? error.code : "";
    const diagnostic = error && typeof error.diagnostic === "string" ? error.diagnostic.replace(/\s+/gu, " ").trim() : "";
    let text3 = [code, diagnostic].filter(Boolean).join(": ");
    if (!text3 && typeof change.packageResult?.output === "string") text3 = change.packageResult.output.replace(/\s+/gu, " ").trim();
    if (!text3 && typeof error?.message === "string") text3 = error.message;
    return text3.length > 420 ? text3.slice(0, 417) + "\u2026" : text3;
  }
  function classifyUpdateResult(result) {
    if (!result || typeof result !== "object" || !result.result || typeof result.result !== "object") {
      return { status: "unknown", detail: "" };
    }
    const change = result.result;
    if (result.step === "install" && !failedChange(change)) {
      return { status: change.application === "restart-required" ? "restart" : "success", detail: "" };
    }
    if (result.step === "check") return { status: "refused", stage: "check", detail: changeDetail(change) };
    if (result.step === "remove") return { status: "removeFailed", stage: "remove", detail: changeDetail(change) };
    if (result.step === "install") {
      if (result.restore !== void 0) {
        return failedChange(result.restore) ? { status: "broken", detail: changeDetail(change), restoreDetail: changeDetail(result.restore) } : { status: "restored", detail: changeDetail(change) };
      }
      return { status: "failed", detail: changeDetail(change) };
    }
    return { status: "failed", detail: changeDetail(change) };
  }
  function codeError(code, message) {
    const error = new Error(message || code);
    error.code = code;
    return error;
  }
  function readJson(storage, key) {
    if (!storage || typeof storage.getItem !== "function") return void 0;
    try {
      const raw = storage.getItem(key);
      if (typeof raw !== "string" || raw === "") return void 0;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : void 0;
    } catch (_error) {
      return void 0;
    }
  }
  function writeJson(storage, key, value) {
    if (!storage || typeof storage.setItem !== "function") return;
    try {
      if (value === void 0) storage.removeItem(key);
      else storage.setItem(key, JSON.stringify(value));
    } catch (_error) {
    }
  }
  function createController(options) {
    const packageName = options.packageName;
    const repo = options.repo;
    const owner = options.owner || OWNER;
    const repos = Array.from(/* @__PURE__ */ new Set([repo, ...options.repos || []])).filter(Boolean);
    const remote = options.remote;
    if (typeof packageName !== "string" || !packageName) throw new Error("packageName is required");
    if (typeof repo !== "string" || !REPO_RE.test(repo)) throw new Error("repo is required");
    const storage = options.storage || (typeof globalThis !== "undefined" ? globalThis.localStorage : void 0);
    const now = options.now || (() => Date.now());
    const fetchImpl = options.fetchImpl || (typeof fetch === "function" ? fetch : void 0);
    const cacheKey = `dsh.githubUpdater.cache.${owner}.${repo}`;
    const pendingKey = `dsh.githubUpdater.pending.${packageName}`;
    const listeners = /* @__PURE__ */ new Set();
    let disposed = false;
    let generation = 0;
    let checkFlight;
    let activeRequestId;
    let removeStateListener;
    let autoAttempted = false;
    let state = {
      phase: "idle",
      installed: null,
      latest: null,
      canUpdate: false,
      checkedAt: null,
      error: null,
      warning: null,
      steps: [],
      targetVersion: null,
      justUpdated: null,
      restartRequired: false
    };
    function emit(patch) {
      state = { ...state, ...patch };
      for (const listener of [...listeners]) {
        try {
          listener();
        } catch (_error) {
        }
      }
    }
    function bestRelease(tags) {
      return highestStable(tags);
    }
    async function fetchTags() {
      if (typeof fetchImpl !== "function") throw codeError("network", "fetch is unavailable");
      const url = `https://api.github.com/repos/${owner}/${encodeURIComponent(repo)}/tags?per_page=100`;
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), CHECK_TIMEOUT_MS);
      let response;
      try {
        response = await fetchImpl(url, {
          signal: abort.signal,
          headers: { accept: "application/json" },
          cache: "no-store"
        });
      } catch (error) {
        if (error?.name === "AbortError" || abort.signal.aborted) throw codeError("network", "Request timed out");
        throw codeError("network", error?.message || "Network request failed");
      } finally {
        clearTimeout(timer);
      }
      let remaining;
      try {
        remaining = response.headers?.get?.("x-ratelimit-remaining");
      } catch (_error) {
        remaining = void 0;
      }
      if (!response.ok) {
        if (response.status === 403 || response.status === 429) {
          throw codeError(remaining === "0" ? "rateLimit" : "forbidden", `GitHub responded ${response.status}`);
        }
        if (response.status === 404) throw codeError("repoNotFound", "GitHub responded 404");
        throw codeError("network", `GitHub responded ${response.status}`);
      }
      let tags;
      try {
        tags = await response.json();
      } catch (_error) {
        throw codeError("invalid", "GitHub returned invalid JSON");
      }
      if (!Array.isArray(tags)) throw codeError("invalid", "GitHub returned no tag list");
      return tags.map((entry) => ({ name: entry?.name, sha: entry?.sha ?? entry?.commit?.sha })).filter((entry) => typeof entry.name === "string" && COMMIT_RE.test(entry.sha));
    }
    async function readBundle() {
      if (!remote?.pluginManager || typeof remote.pluginManager.listBundles !== "function") {
        throw codeError("loadFailed", "plugin manager is unavailable");
      }
      let answer;
      try {
        answer = await remote.pluginManager.listBundles({ names: [packageName] });
      } catch (error) {
        throw codeError("loadFailed", error?.message || "listBundles failed");
      }
      if (answer && answer.ok === false) throw codeError("loadFailed", answer.error?.message || "listBundles failed");
      const list = Array.isArray(answer?.value) ? answer.value : Array.isArray(answer) ? answer : [];
      const bundle = list.find((item2) => item2 && item2.name === packageName);
      if (!bundle) return void 0;
      const version2 = typeof bundle.version === "string" && VERSION_RE.test(bundle.version) ? bundle.version : void 0;
      return {
        version: version2,
        installed: bundle.installed === true,
        availability: bundle.availability,
        enabled: bundle.enabled !== false,
        update: bundle.update === "git" ? "git" : void 0,
        source: typeof bundle.source === "string" ? bundle.source : void 0,
        readOnlyReason: bundle.readOnlyReason,
        official: bundle.official === true
      };
    }
    function errorInfo(error, fallback) {
      return {
        code: typeof error?.code === "string" && error.code ? error.code : "checkFailed",
        detail: String(error?.message || fallback || "").replace(/\s+/gu, " ").trim().slice(0, 420)
      };
    }
    async function runCheck(force) {
      if (disposed) return;
      const my = ++generation;
      emit({ phase: "checking", error: null, warning: null, steps: [], targetVersion: null, restartRequired: false, justUpdated: null });
      let bundle;
      try {
        bundle = await readBundle();
      } catch (error) {
        if (my !== generation || disposed) return;
        emit({ phase: "error", error: { code: "loadFailed", detail: errorInfo(error).detail }, checkedAt: now(), latest: null, canUpdate: false });
        return;
      }
      if (my !== generation || disposed) return;
      if (bundle === void 0 || !bundle.installed || bundle.availability === "missing" || bundle.version === void 0) {
        emit({ phase: "error", error: { code: "notInstalled", detail: "" }, checkedAt: now(), latest: null, canUpdate: false });
        return;
      }
      const installed = {
        version: bundle.version,
        update: bundle.update,
        source: bundle.source,
        enabled: bundle.enabled,
        official: bundle.official
      };
      const pending = readJson(storage, pendingKey);
      let justUpdated = null;
      let restartRequired = false;
      if (pending && typeof pending === "object") {
        if (pending.version === installed.version) {
          justUpdated = pending.version;
          restartRequired = pending.restartRequired === true;
        }
        writeJson(storage, pendingKey, void 0);
      }
      let tags = null;
      let warning = null;
      let failure2 = null;
      const cached = readJson(storage, cacheKey);
      const cachedTags = cached && Array.isArray(cached.tags) ? cached.tags : void 0;
      if (!force && cachedTags !== void 0 && typeof cached.fetchedAt === "number" && now() - cached.fetchedAt < CACHE_TTL && now() - cached.fetchedAt >= 0) {
        tags = cachedTags;
      }
      if (tags === null) {
        try {
          tags = await fetchTags();
          writeJson(storage, cacheKey, { fetchedAt: now(), tags });
        } catch (error) {
          failure2 = errorInfo(error);
          if (cachedTags !== void 0) {
            tags = cachedTags;
            warning = { code: failure2.code, detail: failure2.detail };
          } else {
            if (my !== generation || disposed) return;
            emit({
              phase: "error",
              installed,
              latest: null,
              canUpdate: false,
              checkedAt: now(),
              error: failure2,
              warning: null,
              justUpdated: null,
              restartRequired: false
            });
            return;
          }
        }
      }
      if (my !== generation || disposed) return;
      const highest = bestRelease(tags);
      const latest = selectLatestRelease(tags, installed.version);
      let spec;
      let sourceProblem = null;
      if (latest !== void 0 && installed.update === "git") {
        spec = specFromInstalledSource(installed.source, owner, repos, latest.commit);
        if (spec === void 0) sourceProblem = "notUpdatable";
      }
      const canUpdate = latest !== void 0 && installed.update === "git" && spec !== void 0;
      if (highest === void 0 && failure2 === null) {
        const noTags = { code: "noTags", detail: "" };
        emit({ phase: "error", installed, latest: null, canUpdate: false, checkedAt: now(), error: noTags, warning: null, justUpdated, restartRequired });
        return;
      }
      if (latest === void 0 && failure2 !== null && warning === null) {
        emit({ phase: "error", installed, latest: null, canUpdate: false, checkedAt: now(), error: failure2, warning: null, justUpdated, restartRequired });
        return;
      }
      emit({
        phase: "ready",
        installed,
        latest: latest ?? null,
        newest: highest ?? null,
        targetSpec: spec ?? null,
        sourceProblem,
        canUpdate,
        checkedAt: now(),
        error: failure2 !== null && warning === null ? failure2 : null,
        warning,
        justUpdated,
        restartRequired,
        steps: []
      });
    }
    function check(force = false) {
      if (disposed || state.phase === "updating") return Promise.resolve();
      if (checkFlight !== void 0) return checkFlight;
      checkFlight = runCheck(force === true).catch((error) => {
        if (!disposed) {
          emit({ phase: "error", error: { code: "checkFailed", detail: errorInfo(error).detail }, checkedAt: now(), latest: null, canUpdate: false });
        }
      }).finally(() => {
        checkFlight = void 0;
      });
      return checkFlight;
    }
    function ensureChecked() {
      if (disposed || state.phase === "updating" || state.phase === "checking") return Promise.resolve();
      if (autoAttempted) return Promise.resolve();
      autoAttempted = true;
      return check(false);
    }
    function makeRequestId() {
      if (options.randomUUID) return options.randomUUID();
      if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
      return "update-" + now().toString(36) + "-" + Math.random().toString(36).slice(2, 12);
    }
    async function listenForSteps(requestId) {
      activeRequestId = requestId;
      if (removeStateListener !== void 0) return;
      if (!remote || typeof remote.$on !== "function") return;
      try {
        const dispose2 = remote.$on("plugin-manager/update-state", (progress) => {
          if (disposed || activeRequestId === void 0 || progress?.requestId !== activeRequestId || state.phase !== "updating") return;
          if (!STEP_ORDER.includes(progress.step) || state.steps.includes(progress.step)) return;
          emit({ steps: [...state.steps, progress.step] });
        });
        if (typeof dispose2 === "function") removeStateListener = dispose2;
      } catch (_error) {
      }
    }
    async function install() {
      if (disposed || state.phase === "updating") return;
      const { latest, installed, targetSpec } = state;
      if (!installed || !latest || !state.canUpdate || typeof targetSpec !== "string") return;
      const requestId = makeRequestId();
      const pending = { version: latest.version, commit: latest.commit, requestId, startedAt: now() };
      writeJson(storage, pendingKey, pending);
      const my = ++generation;
      emit({ phase: "updating", steps: [], targetVersion: latest.version, error: null, warning: null, restartRequired: false, justUpdated: null });
      await listenForSteps(requestId);
      let answer;
      let thrown;
      try {
        answer = await remote.pluginManager.updateBundle(packageName, latest.version, { spec: targetSpec, requestId });
      } catch (error) {
        thrown = error;
      }
      activeRequestId = void 0;
      if (disposed || my !== generation) return;
      if (thrown !== void 0) {
        writeJson(storage, pendingKey, void 0);
        let after;
        try {
          after = await readBundle();
        } catch (_error) {
          after = void 0;
        }
        if (after?.version === latest.version) {
          emit({
            phase: "done",
            installed: { ...installed, version: latest.version, update: "git" },
            latest: null,
            canUpdate: false,
            justUpdated: latest.version,
            targetVersion: latest.version,
            restartRequired: false,
            error: null
          });
          return;
        }
        emit({
          phase: "error",
          error: { code: "unknown", detail: errorInfo(thrown).detail },
          targetVersion: latest.version,
          canUpdate: state.canUpdate,
          installed,
          latest
        });
        return;
      }
      writeJson(storage, pendingKey, void 0);
      if (answer && answer.ok === false) {
        let after;
        try {
          after = await readBundle();
        } catch (_error) {
          after = void 0;
        }
        if (after?.version === latest.version) {
          emit({
            phase: "done",
            installed: { ...installed, version: latest.version, update: "git" },
            latest: null,
            canUpdate: false,
            justUpdated: latest.version,
            targetVersion: latest.version,
            restartRequired: false,
            error: null
          });
          return;
        }
        emit({
          phase: "error",
          error: { code: "updateFailed", detail: errorInfo(answer.error, "update failed").detail },
          targetVersion: latest.version,
          canUpdate: state.canUpdate,
          installed,
          latest
        });
        return;
      }
      const value = answer && answer.ok === true ? answer.value : answer;
      const outcome = classifyUpdateResult(value);
      if (outcome.status === "success" || outcome.status === "restart") {
        emit({
          phase: "done",
          installed: { ...installed, version: latest.version, update: "git" },
          latest: null,
          canUpdate: false,
          targetVersion: latest.version,
          justUpdated: latest.version,
          restartRequired: outcome.status === "restart",
          error: null
        });
        return;
      }
      emit({
        phase: "error",
        error: { code: "updateFailed", outcome: outcome.status, detail: outcome.detail || outcome.restoreDetail || "" },
        targetVersion: latest.version,
        canUpdate: state.canUpdate,
        installed,
        latest
      });
    }
    function dispose() {
      disposed = true;
      generation += 1;
      if (typeof removeStateListener === "function") {
        try {
          removeStateListener();
        } catch (_error) {
        }
      }
      removeStateListener = void 0;
      listeners.clear();
    }
    return {
      packageName,
      repo,
      owner,
      repos,
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      getSnapshot() {
        return state;
      },
      ensureChecked,
      check,
      install,
      refreshAfterExternalChange: () => check(false),
      dispose
    };
  }
  function createUi() {
    if (typeof React3?.createElement !== "function" || typeof React3?.useSyncExternalStore !== "function") {
      throw new Error("React 19 is required for the GitHub updater UI");
    }
    const h2 = React3.createElement;
    function useLocale(scope) {
      const locale = scope?.locale;
      const subscribe = React3.useCallback((callback) => {
        try {
          if (locale && typeof locale.subscribe === "function") return locale.subscribe(callback) ?? (() => {
          });
        } catch (_error) {
        }
        return () => {
        };
      }, [locale]);
      const read3 = React3.useCallback(() => {
        try {
          return locale?.getSnapshot?.().active ?? locale?.getLocale?.().active ?? "en";
        } catch (_error) {
          return "en";
        }
      }, [locale]);
      return React3.useSyncExternalStore(subscribe, read3, read3);
    }
    function useController(controller) {
      const subscribe = React3.useCallback((callback) => controller.subscribe(callback), [controller]);
      const read3 = React3.useCallback(() => controller.getSnapshot(), [controller]);
      return React3.useSyncExternalStore(subscribe, read3, read3);
    }
    const STYLE = `
.dsh-github-update-panel{display:flex;flex-direction:column;gap:10px;margin:0 0 18px;padding:14px 16px;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px;}
.dsh-github-update-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap;}
.dsh-github-update-title{margin:0;font-size:14px;font-weight:600;line-height:22px;}
.dsh-github-update-sub{margin:2px 0 0;color:var(--dsw-alias-label-secondary);}
.dsh-github-update-meta{display:flex;flex-wrap:wrap;gap:4px 16px;color:var(--dsw-alias-label-secondary);}
.dsh-github-update-meta strong{color:var(--dsw-alias-label-primary);font-weight:500;}
.dsh-github-update-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap;}
.dsh-github-update-btn{appearance:none;cursor:pointer;font:inherit;font-weight:500;border-radius:8px;padding:5px 12px;min-height:30px;border:1px solid var(--dsw-alias-border-l2);background:transparent;color:var(--dsw-alias-label-primary);}
.dsh-github-update-btn:disabled{opacity:.55;cursor:default;}
.dsh-github-update-btn.is-primary{border-color:transparent;background:var(--dsw-alias-brand-primary);color:#fff;}
.dsh-github-update-btn.is-link{min-height:24px;padding:2px 4px;border:none;background:transparent;color:var(--dsw-alias-brand-primary);text-decoration:underline;text-underline-offset:2px;}
.dsh-github-update-status{display:flex;align-items:flex-start;gap:7px;min-width:0;}
.dsh-github-update-dot{flex:0 0 auto;width:7px;height:7px;border-radius:50%;margin-top:6px;background:var(--dsw-alias-label-secondary);}
.dsh-github-update-status.is-good .dsh-github-update-dot{background:#1f9d55;}
.dsh-github-update-status.is-busy .dsh-github-update-dot{background:var(--dsw-alias-brand-primary);}
.dsh-github-update-status.is-error{color:var(--dsw-alias-label-primary);}
.dsh-github-update-status.is-error .dsh-github-update-dot{background:#d64545;}
.dsh-github-update-status.is-warn .dsh-github-update-dot{background:#d99320;}
.dsh-github-update-steps{margin:0;padding:0 0 0 16px;color:var(--dsw-alias-label-secondary);}
.dsh-github-update-detail{overflow-wrap:anywhere;word-break:break-word;color:var(--dsw-alias-label-secondary);}
.dsh-github-update-action{display:inline-flex;}
.dsh-github-update-action button{appearance:none;cursor:pointer;font:inherit;font-weight:500;border-radius:8px;padding:5px 12px;min-height:30px;border:1px solid transparent;background:var(--dsw-alias-brand-primary);color:#fff;}
.dsh-github-update-action button:disabled{opacity:.6;cursor:default;}
@media(hover:hover){.dsh-github-update-btn:not(:disabled):not(.is-link):hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 7%,transparent);}.dsh-github-update-btn.is-primary:not(:disabled):hover{filter:brightness(1.08);}}
.dsh-github-update-btn:focus-visible,.dsh-github-update-action button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px;}
`;
    const style2 = () => h2("style", { key: "dsh-github-update-style" }, STYLE);
    function statusMessage(t, state) {
      if (state.phase === "error") {
        const code = state.error?.code;
        let main = t("checkFailed");
        if (code === "notInstalled") main = t("notInstalled");
        else if (code === "notUpdatable") main = t("notUpdatable");
        else if (code === "network") main = t("network");
        else if (code === "rateLimit") main = t("rateLimit");
        else if (code === "forbidden") main = t("forbidden");
        else if (code === "repoNotFound") main = t("repoNotFound");
        else if (code === "noTags") main = t("noTags");
        else if (code === "invalid") main = t("invalid");
        else if (code === "loadFailed") main = t("loadFailed");
        else if (code === "updateFailed") {
          const outcome = state.error.outcome;
          main = outcome === "restored" ? `${t("updateFailed")} ${t("restored")}` : outcome === "broken" ? t("broken") : outcome === "refused" ? t("refused") : outcome === "removeFailed" ? t("removeFailed") : outcome === "restoreFailed" ? t("restoreFailed") : outcome === "unknown" ? t("unknown") : t("updateFailed");
        } else if (code === "unknown") main = t("unknown");
        return { tone: "error", text: main };
      }
      if (state.phase === "done") {
        return { tone: "good", text: state.restartRequired ? t("restart", { version: state.justUpdated }) : t("updated", { version: state.justUpdated }) };
      }
      if (state.phase === "checking") return { tone: "busy", text: t("checking") };
      if (state.warning) return { tone: "warn", text: t("stale") };
      if (state.installed && state.installed.update !== "git") return { tone: "warn", text: t("manual") };
      if (state.canUpdate && state.latest) return { tone: "warn", text: t("available", { version: state.latest.version }) };
      if (state.sourceProblem === "notUpdatable") return { tone: "warn", text: t("notUpdatable") };
      if (state.installed?.version) return { tone: "good", text: t("upToDate", { version: state.installed.version }) };
      return { tone: "", text: "" };
    }
    function detailText(t, state) {
      if (state.error?.detail) return t("detail", { detail: state.error.detail });
      if (state.warning?.detail) return t("detail", { detail: state.warning.detail });
      return "";
    }
    function GithubUpdatePanel(props) {
      const { controller, scope, subject } = props;
      const match = subject?.kind === "bundle" && subject?.pkg?.name === controller.packageName;
      const state = useController(controller);
      const localeId = useLocale(scope);
      const t = translator(localeId);
      React3.useEffect(() => {
        if (match) void controller.ensureChecked();
      }, [match, controller]);
      if (!match) return null;
      const message = statusMessage(t, state);
      const detail = detailText(t, state);
      const releases = `https://github.com/${controller.owner}/${controller.repo}/releases`;
      const showProgress = state.phase === "updating";
      const steps = showProgress ? state.steps.length ? state.steps : ["checking"] : [];
      return h2(
        "section",
        { className: "dsh-github-update-panel", "data-dsh-github-update": controller.packageName, "aria-label": t("panelTitle") },
        style2(),
        h2(
          "div",
          { className: "dsh-github-update-head" },
          h2(
            "div",
            null,
            h2("h3", { className: "dsh-github-update-title" }, t("panelTitle")),
            h2("p", { className: "dsh-github-update-sub" }, t("subtitle"))
          ),
          state.phase === "ready" || state.phase === "error" || state.phase === "done" ? h2(
            "div",
            { className: "dsh-github-update-actions" },
            h2("button", { type: "button", className: "dsh-github-update-btn", disabled: state.phase === "checking" || state.phase === "updating", onClick: () => {
              void controller.check(true);
            } }, t("checkAgain"))
          ) : null
        ),
        state.installed || state.latest ? h2(
          "div",
          { className: "dsh-github-update-meta" },
          state.installed?.version ? h2("span", null, t("current") + ": ", h2("strong", null, "v" + state.installed.version)) : null,
          state.latest?.version ? h2("span", null, t("latest") + ": ", h2("strong", null, "v" + state.latest.version)) : null
        ) : null,
        message.text ? h2(
          "div",
          { className: `dsh-github-update-status ${message.tone ? "is-" + message.tone : ""}` },
          h2("span", { className: "dsh-github-update-dot", "aria-hidden": "true" }),
          h2("span", null, message.text)
        ) : null,
        detail ? h2("div", { className: "dsh-github-update-detail" }, detail) : null,
        showProgress ? h2(
          "div",
          { role: "status" },
          h2(
            "ol",
            { className: "dsh-github-update-steps" },
            steps.map((step, index) => h2("li", { key: step + index }, t("step_" + step, { version: state.targetVersion || state.latest?.version || "" })))
          )
        ) : null,
        state.canUpdate && state.latest ? h2(
          "div",
          { className: "dsh-github-update-actions" },
          h2("button", {
            type: "button",
            className: "dsh-github-update-btn is-primary",
            disabled: state.phase === "updating" || state.phase === "checking",
            onClick: () => {
              void controller.install();
            }
          }, t("updateTo", { version: state.latest.version })),
          h2("a", { className: "dsh-github-update-btn is-link", href: releases, target: "_blank", rel: "noopener noreferrer" }, t("releases"))
        ) : h2(
          "div",
          { className: "dsh-github-update-actions" },
          h2("a", { className: "dsh-github-update-btn is-link", href: releases, target: "_blank", rel: "noopener noreferrer" }, t("releases"))
        ),
        state.phase === "updating" ? h2("div", { role: "status", className: "dsh-github-update-sub" }, t("note")) : null,
        state.phase === "ready" && state.canUpdate ? h2("div", { className: "dsh-github-update-sub" }, t("note")) : null
      );
    }
    function GithubUpdateAction(props) {
      const { controller, scope, subject } = props;
      const match = (subject?.kind === "bundle" || subject?.kind === "row") && subject?.pkg?.name === controller.packageName;
      const state = useController(controller);
      const localeId = useLocale(scope);
      const t = translator(localeId);
      React3.useEffect(() => {
        if (match) void controller.ensureChecked();
      }, [match, controller]);
      if (!match) return null;
      if (state.phase === "updating") {
        return h2(
          "span",
          { className: "dsh-github-update-action", "data-dsh-github-update-action": controller.packageName },
          style2(),
          h2("button", { type: "button", disabled: true }, t("updating", { version: state.targetVersion || state.latest?.version || "" }))
        );
      }
      if (state.canUpdate && state.latest) {
        return h2(
          "span",
          { className: "dsh-github-update-action", "data-dsh-github-update-action": controller.packageName },
          style2(),
          h2("button", {
            type: "button",
            title: state.latest.version ? t("available", { version: state.latest.version }) : void 0,
            onClick: () => {
              void controller.install();
            }
          }, t("updateTo", { version: state.latest.version }))
        );
      }
      return null;
    }
    return { GithubUpdatePanel, GithubUpdateAction, useLocale };
  }
  function installGithubUpdater(ctx, React4, options) {
    if (!ctx || typeof ctx.inject !== "function") return void 0;
    const ui = createUi.call(null, React4);
    return ctx.inject(["slots", "locale", "remote", "remote:pluginManager"], (scope) => {
      const controller = createController({
        ...options,
        remote: scope.remote,
        locale: scope.locale
      });
      scope.effect(() => () => controller.dispose(), `github-updater: ${options.packageName}`);
      scope.slots.inject("plugins.detail.actions", () => scope.slots.register({
        name: "plugins.detail.actions",
        id: `${options.packageName}-github-update-action`,
        order: 35
      }, (props) => h(ui.GithubUpdateAction, { ...props, controller, scope })));
      scope.slots.inject("plugins.bundle.settings", () => scope.slots.register({
        name: "plugins.bundle.settings",
        id: `${options.packageName}-github-update-panel`,
        order: 5
      }, (props) => h(ui.GithubUpdatePanel, { ...props, controller, scope })));
    });
  }
  const h = React3?.createElement ? React3.createElement.bind(React3) : void 0;
  return {
    OWNER,
    STRINGS,
    languageFor,
    translator,
    parseVersion,
    compareVersions,
    highestStable,
    selectLatestRelease,
    buildGitSpec,
    specFromInstalledSource,
    classifyUpdateResult,
    createController,
    createUi,
    installGithubUpdater
  };
}

// advanced-debug-preference.mjs
var ADVANCED_DEBUG_STORAGE_KEY = "relay.ui.advanced-debug";
var AdvancedDebugPreference = class {
  constructor({ storage = availableStorage(), eventTarget = availableEventTarget() } = {}) {
    this.storage = storage;
    this.eventTarget = eventTarget;
    this.listeners = /* @__PURE__ */ new Set();
    this.value = readPreference(storage);
    this.onStorage = (event) => {
      if (event?.key !== ADVANCED_DEBUG_STORAGE_KEY) return;
      this.update(readPreference(this.storage), false);
    };
    this.eventTarget?.addEventListener?.("storage", this.onStorage);
  }
  getSnapshot = () => this.value;
  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  set(enabled) {
    this.update(Boolean(enabled), true);
  }
  dispose() {
    this.eventTarget?.removeEventListener?.("storage", this.onStorage);
    this.listeners.clear();
  }
  update(next, persist) {
    if (persist) writePreference(this.storage, next);
    if (next === this.value) return;
    this.value = next;
    for (const listener of this.listeners) listener();
  }
};
function readPreference(storage) {
  try {
    return storage?.getItem?.(ADVANCED_DEBUG_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}
function writePreference(storage, enabled) {
  try {
    storage?.setItem?.(ADVANCED_DEBUG_STORAGE_KEY, enabled ? "true" : "false");
  } catch {
  }
}
function availableStorage() {
  try {
    return globalThis.localStorage;
  } catch {
    return void 0;
  }
}
function availableEventTarget() {
  return globalThis.window;
}

// dsh-client-compat.mjs
function sessionPreset(session) {
  if (session?.projectionValues && Object.hasOwn(session.projectionValues, "agentPreset")) {
    return session.projectionValues.agentPreset;
  }
  return session?.agentPreset;
}
var service = (ctx, name) => typeof ctx.get === "function" ? ctx.get(name) : ctx[name];
var selectionSources = /* @__PURE__ */ new WeakMap();
function sessionSelection(ctx) {
  const binding = service(ctx, "uiSession")?.adapter?.current;
  const source2 = binding ?? service(ctx, "sessions")?.list;
  if (typeof source2?.getSnapshot !== "function" || typeof source2.subscribe !== "function") {
    throw new Error("DSH current Session selection interface is unavailable");
  }
  const cached = selectionSources.get(source2);
  if (cached) return cached;
  let snapshot = Object.freeze({ current: void 0 });
  const mapped = {
    getSnapshot() {
      const value = source2.getSnapshot();
      const selected = binding ? value?.key : value?.current;
      const current = typeof selected === "string" && selected.trim() ? selected : void 0;
      if (snapshot.current !== current) snapshot = Object.freeze({ current });
      return snapshot;
    },
    subscribe(listener) {
      return source2.subscribe(listener);
    }
  };
  selectionSources.set(source2, mapped);
  return mapped;
}
function openDshSession(ctx, sessionId) {
  const navigation = service(ctx, "uiWorkspace");
  if (typeof navigation?.openSession === "function") return navigation.openSession(sessionId);
  const sessions = service(ctx, "sessions");
  if (typeof sessions?.open === "function") return sessions.open(sessionId);
  throw new Error("DSH Session navigation interface is unavailable");
}
function modelDirectory(ctx, sessionId) {
  const directories = service(ctx, "modelDirectories");
  if (directories) return directories.directoryFor(sessionId);
  const sessions = service(ctx, "connection")?.api?.sessions;
  if (!sessions) throw new Error("DSH model selection interface is unavailable");
  return {
    async load() {
      const response = await sessions.models({ sessionId });
      if (!response.result.ok) throw new Error("DSH model discovery failed");
      return response.result.value;
    },
    async select(selection) {
      const response = await sessions.selectModel({ sessionId, ...selection });
      if (!response.result.ok) throw new Error("DSH model selection failed");
    }
  };
}

// model-selection.mjs
var DEFAULT_RETRY_DELAYS_MS = Object.freeze([50, 250, 1e3]);
function installModelSelection(ctx, preset, provider, otherProvider, { retryDelaysMs = DEFAULT_RETRY_DELAYS_MS } = {}) {
  const selection = sessionSelection(ctx);
  const isDefaultPreset = (value) => value === void 0 || value === "standard" || value === "standard-wsl";
  const operations = /* @__PURE__ */ new Map();
  const desired = /* @__PURE__ */ new Map();
  const pending = /* @__PURE__ */ new Set();
  const retryTimers = /* @__PURE__ */ new Map();
  let stopped = false;
  let nextGeneration = 1;
  const clearRetry = (id2) => {
    const timer = retryTimers.get(id2);
    if (timer !== void 0) clearTimeout(timer);
    retryTimers.delete(id2);
  };
  const currentTarget = (id2, target) => {
    const list = ctx.sessions.list.getSnapshot();
    const latest = list.byId[id2];
    return !stopped && selection.getSnapshot().current === id2 && latest?.blank === true && desired.get(id2)?.generation === target.generation && sessionPreset(latest) === target.selectedPreset;
  };
  const retry = (id2, target) => {
    if (!currentTarget(id2, target) || retryTimers.has(id2)) return;
    const delay = retryDelaysMs[target.retry];
    if (delay === void 0) return;
    target.retry += 1;
    retryTimers.set(id2, setTimeout(() => {
      retryTimers.delete(id2);
      if (currentTarget(id2, target)) void reconcile(id2, target);
    }, delay));
  };
  const reconcile = async (id2, target) => {
    if (!currentTarget(id2, target) || operations.has(id2)) return;
    operations.set(id2, target.generation);
    try {
      const directory = modelDirectory(ctx, id2);
      const models = await directory.load();
      if (!currentTarget(id2, target)) return;
      if (!models.current) {
        retry(id2, target);
        return;
      }
      const currentProvider = models.current.provider;
      if (target.selectedPreset !== preset && currentProvider !== provider) return;
      const group = target.selectedPreset === preset ? models.groups.find((candidate) => candidate.id === provider) : isDefaultPreset(target.selectedPreset) && currentProvider === provider ? models.groups.find((candidate) => candidate.id !== provider && candidate.id !== otherProvider && candidate.id !== "roy-openai-api" && !(candidate.id === "openai-codex" && candidate.models[0]?.id?.startsWith("api.")) && !candidate.id.startsWith("relay-") && candidate.models.length > 0) : null;
      if (target.selectedPreset === preset && currentProvider === provider) return;
      if (!group || group.models.length === 0) {
        retry(id2, target);
        return;
      }
      const model = group.models[0];
      const result = await directory.select({
        provider: group.id,
        model: model.id,
        ...model.reasoning?.defaultEffort ? { reasoningEffort: model.reasoning.defaultEffort } : {}
      });
      if (result?.ok === false) throw new Error("Model selection was refused");
      if (!currentTarget(id2, target)) return;
      clearRetry(id2);
    } catch {
      retry(id2, target);
    } finally {
      operations.delete(id2);
      if (pending.delete(id2)) sync();
    }
  };
  const sync = () => {
    if (stopped) return;
    const list = ctx.sessions.list.getSnapshot();
    const id2 = selection.getSnapshot().current;
    for (const candidate of desired.keys()) {
      if (candidate === id2) continue;
      clearRetry(candidate);
      desired.delete(candidate);
      pending.delete(candidate);
    }
    const selectedPreset = sessionPreset(list.byId[id2]);
    if (id2 === void 0 || list.byId[id2]?.blank !== true || selectedPreset !== preset && !isDefaultPreset(selectedPreset)) {
      if (id2 !== void 0) {
        clearRetry(id2);
        desired.delete(id2);
        pending.delete(id2);
      }
      return;
    }
    const desiredKey = `${selectedPreset ?? "standard"}`;
    let target = desired.get(id2);
    if (!target || target.key !== desiredKey) {
      clearRetry(id2);
      target = { key: desiredKey, selectedPreset, generation: nextGeneration++, retry: 0 };
      desired.set(id2, target);
    }
    if (operations.has(id2)) {
      pending.add(id2);
      return;
    }
    void reconcile(id2, target);
  };
  const offCatalog = ctx.sessions.list.subscribe(sync);
  const offSelection = selection.subscribe(sync);
  sync();
  return () => {
    stopped = true;
    offCatalog();
    offSelection();
    for (const id2 of retryTimers.keys()) clearRetry(id2);
  };
}

// src/client/legacy-style-data.json
var legacy_style_data_default = {
  AdvancedDebug: '.Y4qSZW_section{width:100%;max-width:780px;color:var(--dsw-alias-label-primary)}.Y4qSZW_settingRow{border-bottom:1px solid var(--dsw-alias-border-l2);justify-content:space-between;align-items:center;gap:20px;min-height:58px;padding:8px 0;display:flex}.Y4qSZW_statusRow{border-bottom:1px solid var(--dsw-alias-border-l2);align-items:flex-start;gap:10px;min-height:70px;padding:10px 0;display:flex}.Y4qSZW_statusDot{background:var(--dsw-alias-label-tertiary);border-radius:50%;flex:none;width:8px;height:8px;margin-top:6px}.Y4qSZW_statusRow[data-codex-status=connected] .Y4qSZW_statusDot{background:#27a65b}.Y4qSZW_statusRow[data-codex-status=connection-failed] .Y4qSZW_statusDot,.Y4qSZW_statusRow[data-codex-status=unavailable] .Y4qSZW_statusDot,.Y4qSZW_statusRow[data-codex-status=rebind-required] .Y4qSZW_statusDot{background:#d94841}.Y4qSZW_settingCopy code{color:var(--dsw-alias-label-tertiary);font-size:11px}.Y4qSZW_statusBadge{border-radius:999px;padding:2px 7px;font-size:11px;font-weight:600;line-height:16px}.Y4qSZW_statusError{color:#d94841;background:#d9484124}.Y4qSZW_statusRebind{color:#a95d00;background:#c26a0029}.Y4qSZW_settingCopy{flex-direction:column;gap:2px;min-width:0;display:flex}.Y4qSZW_settingCopy strong{font-size:14px;font-weight:500;line-height:20px}.Y4qSZW_settingCopy span{color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}.Y4qSZW_switch{cursor:pointer;flex:none;width:36px;height:20px;display:inline-flex;position:relative}.Y4qSZW_switch input{opacity:0;width:1px;height:1px;position:absolute}.Y4qSZW_switch span{background:var(--dsw-alias-fill-l2);border-radius:10px;width:100%;transition:background-color .12s}.Y4qSZW_switch span:after{background:var(--dsw-alias-bg-layer-1);content:"";border-radius:50%;width:16px;height:16px;transition:transform .12s;position:absolute;top:2px;left:2px;box-shadow:0 1px 3px #0003}.Y4qSZW_switch input:checked+span{background:var(--dsw-alias-state-business-primary)}.Y4qSZW_switch input:checked+span:after{transform:translate(16px)}.Y4qSZW_switch input:focus-visible+span{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:2px}.Y4qSZW_marker{display:none}[data-relay-simple-conversation=true] [role=tablist]{display:none}\n',
  CodexActivityView: ".jIHzgW_activity{width:min(100%,960px);color:var(--dsw-alias-label-secondary)}.jIHzgW_row{gap:8px;min-width:0;max-width:100%}.jIHzgW_title{text-overflow:ellipsis;white-space:nowrap;flex:0 auto;min-width:0;font-size:14px;line-height:24px;overflow:hidden}.jIHzgW_summary{min-width:0;color:var(--dsw-alias-label-tertiary);flex:1;align-items:center;gap:8px;font-size:13px;line-height:20px;display:flex}.jIHzgW_summary :first-child{text-overflow:ellipsis;white-space:nowrap;overflow:hidden}.jIHzgW_detail{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-background-container,#f6f6f7);color:var(--dsw-alias-label-secondary);border-radius:8px;margin:8px 0 12px 28px;overflow:hidden}.jIHzgW_detailBlock{min-width:0}.jIHzgW_detailLabel{color:var(--dsw-alias-label-tertiary);padding:10px 12px 0;font-size:13px;line-height:18px}.jIHzgW_detail pre{max-height:360px;color:var(--dsw-alias-label-secondary);font:var(--dsw-font-markdown-code-block-small);white-space:pre-wrap;word-break:break-word;margin:0;padding:10px 12px 12px;overflow:auto}.jIHzgW_provenance{color:var(--dsw-alias-label-tertiary);text-overflow:ellipsis;white-space:nowrap;padding:10px 12px 0;font-size:12px;line-height:18px;overflow:hidden}.jIHzgW_footer{border-top:1px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-tertiary);justify-content:space-between;gap:12px;padding:8px 12px;font-size:13px;line-height:18px;display:flex}\n",
  CodexRelayControls: ".TXiJUq_controls{min-height:28px;color:var(--dsw-alias-label-secondary,#777);white-space:nowrap;align-items:center;gap:6px;font-size:10px;line-height:1.15;display:inline-flex}.TXiJUq_error{white-space:normal;max-width:150px;color:var(--dsw-alias-label-error,#b6323b);font-size:11px}\n",
  CodexStatsPills: ".royStats_root{box-sizing:border-box;min-width:0;max-width:100%;display:flex;flex-wrap:wrap;justify-content:center;align-items:center;gap:4px 12px;font-size:calc(var(--dsh-content-font-size-secondary,13px) - 1px);line-height:calc(20px + var(--dsh-content-font-delta-secondary,0px))}.royStats_anchor{min-width:0;display:inline-flex}.royStats_pill{box-sizing:border-box;max-width:100%;color:var(--dsw-alias-label-tertiary);font:inherit;font-variant-numeric:tabular-nums;line-height:inherit;white-space:nowrap;background:none;border:none;border-radius:999px;align-items:center;gap:6px;padding:1px 8px;display:inline-flex;cursor:pointer}.royStats_pill svg{flex:none}.royStats_pill:hover,.royStats_pill[aria-expanded=true]{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}.royStats_pill:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.royStats_label{text-overflow:ellipsis;min-width:0;overflow:hidden}.royStats_panel{z-index:1100;position:fixed;box-sizing:border-box;min-width:min(300px,100vw - 24px);max-width:min(440px,100vw - 24px);max-height:calc(100vh - 24px);overflow:auto;outline:none;border:none;border-radius:var(--dsw-radius-lg);background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-primary);padding:16px;font-size:12px;line-height:18px}.royStats_title{font-size:13px;font-weight:600;line-height:20px}.royStats_scope{color:var(--dsw-alias-label-tertiary);margin:4px 0 12px;padding-bottom:12px;border-bottom:1px solid var(--dsw-alias-separator-primary)}.royStats_details{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:8px 16px;margin:0;font-variant-numeric:tabular-nums}.royStats_details dt{color:var(--dsw-alias-label-tertiary)}.royStats_details dd{min-width:0;margin:0;text-align:right;overflow-wrap:anywhere}.royStats_note{color:var(--dsw-alias-label-tertiary);margin:12px 0 0;overflow-wrap:anywhere}\n",
  DshCodexContextMeter: ".JOjdMa_root{display:inline-flex;position:relative}.JOjdMa_trigger{corner-shape:round;width:28px;height:28px;color:var(--dsw-alias-label-secondary);cursor:pointer;background:0 0;border:none;border-radius:999px;flex:none;place-items:center;display:grid}.JOjdMa_trigger:hover{background:var(--dsw-alias-interactive-bg-hover)}.JOjdMa_track{fill:none;stroke:var(--dsw-alias-border-l3);stroke-width:2px}.JOjdMa_fill{fill:none;stroke:var(--dsw-alias-label-tertiary);stroke-width:2px;stroke-linecap:round}.JOjdMa_panel{z-index:1100;box-sizing:border-box;white-space:normal;overflow-wrap:anywhere;background:var(--dsw-alias-bg-layer-1);backdrop-filter:none;--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);width:max-content;min-width:min(300px,100vw - 24px);max-width:min(440px,100vw - 24px);box-shadow:var(--dsw-elevation-prominent);color:var(--dsw-alias-label-secondary);cursor:default;border:0;border-radius:var(--dsw-radius-lg);padding:16px;font-size:12px;line-height:18px;position:fixed}.JOjdMa_header{overflow-wrap:anywhere;flex-wrap:wrap;align-items:center;gap:6px;min-width:0;display:flex}.JOjdMa_figures{font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary);margin-left:auto;font-weight:500}.JOjdMa_percent{color:var(--dsw-alias-label-primary);font-weight:500}.JOjdMa_headline{color:var(--dsw-alias-label-tertiary)}.JOjdMa_headline:empty{display:none}.JOjdMa_bar{corner-shape:round;background:var(--dsw-alias-interactive-bg-hover);border-radius:999px;gap:1px;height:4px;margin:10px 0 12px;display:flex;overflow:hidden}.JOjdMa_segment{background:var(--dsw-static-blue-450);border-radius:1px;flex:none;min-width:2px;height:100%}.JOjdMa_sample{white-space:normal;overflow-wrap:anywhere;color:var(--dsw-alias-label-tertiary)}.JOjdMa_unknown{fill:var(--dsw-alias-label-secondary);font-size:9px;font-weight:600}\n",
  WorkspaceImportAction: ".MJ4r_a_dialog{width:min(700px,100vw - 32px)}.MJ4r_a_workspaceChoice{flex-direction:column;gap:7px;min-width:0;display:flex}.MJ4r_a_workspaceChoice label{color:var(--dsw-alias-label-primary);letter-spacing:0;font-size:13px;font-weight:500;line-height:20px}.MJ4r_a_workspaceChoice select{border:1px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-fill-l1);width:100%;min-height:36px;color:var(--dsw-alias-label-primary);font:inherit;letter-spacing:0;border-radius:6px;padding:0 32px 0 10px;font-size:13px}.MJ4r_a_workspaceChoice select:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.MJ4r_a_workspacePath{overflow-wrap:anywhere;color:var(--dsw-alias-label-tertiary);letter-spacing:0;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:17px}.MJ4r_a_body{flex-direction:column;gap:18px;min-height:128px;display:flex}.MJ4r_a_workspace{border-bottom:1px solid var(--dsw-alias-border-l2);flex-direction:column;gap:3px;min-width:0;padding-bottom:12px;display:flex}.MJ4r_a_workspace strong{overflow-wrap:anywhere;color:var(--dsw-alias-label-primary);letter-spacing:0;font-size:14px;font-weight:500;line-height:20px}.MJ4r_a_workspace span{color:var(--dsw-alias-label-tertiary);letter-spacing:0;overflow-wrap:anywhere;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:11px;line-height:17px;overflow:hidden}.MJ4r_a_message,.MJ4r_a_error,.MJ4r_a_success,.MJ4r_a_partial{letter-spacing:0;margin:0;font-size:13px;line-height:20px}.MJ4r_a_message{color:var(--dsw-alias-label-secondary)}.MJ4r_a_error,.MJ4r_a_dangerValue{color:var(--dsw-alias-state-error-primary)}.MJ4r_a_success,.MJ4r_a_accentValue{color:var(--dsw-alias-state-success-primary)}.MJ4r_a_partial{color:var(--dsw-alias-state-error-secondary)}.MJ4r_a_metrics{border-top:1px solid var(--dsw-alias-border-l2);border-left:1px solid var(--dsw-alias-border-l2);grid-template-columns:repeat(2,minmax(0,1fr));margin:0;display:grid}.MJ4r_a_summary{flex-direction:column;gap:14px;min-width:0;display:flex}.MJ4r_a_selectionToolbar{min-height:28px;color:var(--dsw-alias-label-secondary);letter-spacing:0;justify-content:space-between;align-items:center;gap:12px;font-size:12px;line-height:18px;display:flex}.MJ4r_a_selectionToolbar>div{gap:4px;display:flex}.MJ4r_a_selectionToolbar button{min-height:28px;color:var(--dsw-alias-state-business-primary);cursor:pointer;font:inherit;letter-spacing:0;background:0 0;border:0;border-radius:4px;padding:0 8px}.MJ4r_a_selectionToolbar button:hover{background:var(--dsw-alias-fill-l2)}.MJ4r_a_selectionToolbar button:focus-visible,.MJ4r_a_candidates input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}.MJ4r_a_candidates{border-top:1px solid var(--dsw-alias-border-l2);flex-direction:column;max-height:min(390px,48vh);margin:0;padding:0;list-style:none;display:flex;overflow-y:auto}.MJ4r_a_candidates li{border-bottom:1px solid var(--dsw-alias-border-l2);min-width:0}.MJ4r_a_candidates label{cursor:pointer;grid-template-columns:18px minmax(0,1fr);gap:10px;min-width:0;padding:11px 4px;display:grid}.MJ4r_a_candidates input{width:16px;height:16px;accent-color:var(--dsw-alias-state-business-primary);margin:2px 0 0}.MJ4r_a_candidateBody{flex-direction:column;gap:2px;min-width:0;display:flex}.MJ4r_a_candidateHeading{justify-content:space-between;align-items:flex-start;gap:12px;min-width:0;display:flex}.MJ4r_a_candidateHeading strong{overflow-wrap:anywhere;min-width:0;color:var(--dsw-alias-label-primary);letter-spacing:0;font-size:13px;font-weight:500;line-height:19px}.MJ4r_a_candidateHeading>span{color:var(--dsw-alias-state-success-primary);letter-spacing:0;flex:none;font-size:11px;line-height:18px}.MJ4r_a_candidateBody code,.MJ4r_a_candidateBody>span,.MJ4r_a_candidateBody time{overflow-wrap:anywhere;min-width:0;color:var(--dsw-alias-label-tertiary);letter-spacing:0;font-size:11px;line-height:17px}.MJ4r_a_candidateBody code{color:var(--dsw-alias-label-secondary);font-family:ui-monospace,SFMono-Regular,Menlo,monospace}.MJ4r_a_metric{border-right:1px solid var(--dsw-alias-border-l2);border-bottom:1px solid var(--dsw-alias-border-l2);min-width:0;padding:10px 12px}.MJ4r_a_metric dt{color:var(--dsw-alias-label-tertiary);letter-spacing:0;font-size:11px;line-height:16px}.MJ4r_a_metric dd{color:var(--dsw-alias-label-primary);font-variant-numeric:tabular-nums;letter-spacing:0;margin:2px 0 0;font-size:18px;font-weight:500;line-height:24px}.MJ4r_a_progress{flex-direction:column;gap:10px;display:flex}.MJ4r_a_progressCopy{color:var(--dsw-alias-label-secondary);letter-spacing:0;justify-content:space-between;align-items:center;gap:16px;font-size:13px;line-height:20px;display:flex}.MJ4r_a_progressCopy strong{color:var(--dsw-alias-label-primary);font-weight:500}.MJ4r_a_progress progress{width:100%;height:6px;accent-color:var(--dsw-alias-state-business-primary)}.MJ4r_a_failures{flex-direction:column;gap:8px;margin:14px 0 0;padding:0;list-style:none;display:flex}.MJ4r_a_failures li{min-width:0;color:var(--dsw-alias-label-secondary);letter-spacing:0;grid-template-columns:minmax(88px,auto) minmax(0,1fr);gap:10px;font-size:12px;line-height:18px;display:grid}.MJ4r_a_failures code,.MJ4r_a_failures span{overflow-wrap:anywhere}.MJ4r_a_failures code{color:var(--dsw-alias-state-error-primary)}@media (width<=520px){.MJ4r_a_dialog{width:calc(100vw - 20px)}.MJ4r_a_metrics{grid-template-columns:minmax(0,1fr)}.MJ4r_a_selectionToolbar,.MJ4r_a_candidateHeading{flex-direction:column;align-items:flex-start}.MJ4r_a_candidateHeading{gap:2px}}\n"
};

// src/client/LegacyStyles.tsx
var import_jsx_runtime = require("react/jsx-runtime");
function LegacyStyles({ name }) {
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)("style", { "data-roy-relay-style": name, children: legacy_style_data_default[name] });
}

// src/client/AdvancedDebug.tsx
var import_react2 = require("react");

// src/client/AdvancedDebug.module.css
var AdvancedDebug_default = { "marker": "Y4qSZW_marker", "section": "Y4qSZW_section", "settingCopy": "Y4qSZW_settingCopy", "settingRow": "Y4qSZW_settingRow", "statusBadge": "Y4qSZW_statusBadge", "statusDot": "Y4qSZW_statusDot", "statusError": "Y4qSZW_statusError", "statusRebind": "Y4qSZW_statusRebind", "statusRow": "Y4qSZW_statusRow", "switch": "Y4qSZW_switch" };

// src/client/codex-status-client.mjs
var CODEX_STATUS_PATH = "/api/relay/codex/status";
async function fetchCodexStatus(sessionId, fetchImpl = fetch) {
  const query = sessionId ? `?sessionId=${encodeURIComponent(sessionId)}` : "";
  const response = await fetchImpl(`${CODEX_STATUS_PATH}${query}`, {
    method: "GET",
    headers: { accept: "application/json" }
  });
  const body = await response.json().catch(() => null);
  if (!response.ok || !validStatus(body)) {
    throw new Error(body?.message ?? `Codex status failed with HTTP ${response.status}`);
  }
  return body;
}
function statusLocaleKey(status) {
  if (!status) return "statusLoading";
  if (status.state === "connected") return "statusConnected";
  if (status.state === "not-started") return "statusNotStarted";
  if (status.state === "starting") return "statusStarting";
  if (status.state === "rebind-required") return "statusRebindRequired";
  if (status.state === "unavailable") return "statusUnavailable";
  return "statusConnectionFailed";
}
function validStatus(value) {
  return value !== null && typeof value === "object" && typeof value.state === "string" && typeof value.code === "string" && typeof value.message === "string";
}

// src/client/CodexStatus.tsx
var import_react = require("react");
var import_jsx_runtime2 = require("react/jsx-runtime");
function useCodexStatus(sessionId, enabled = true) {
  const [snapshot, setSnapshot] = (0, import_react.useState)(null);
  (0, import_react.useEffect)(() => {
    const setStatus = (status) => setSnapshot(status ? { owner: sessionId, status } : null);
    if (!enabled) {
      setStatus(null);
      return;
    }
    let active = true;
    const refresh = () => {
      void fetchCodexStatus(sessionId).then((value) => {
        if (active) setStatus(value);
      }).catch(() => {
        if (active) setStatus({
          state: "connection-failed",
          code: "CODEX_STATUS_UNAVAILABLE",
          message: "DSH could not read Codex connection status.",
          action: "Restart DSH and try again.",
          changedAt: Date.now()
        });
      });
    };
    refresh();
    const timer = window.setInterval(refresh, 5e3);
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [sessionId, enabled]);
  return enabled && snapshot?.owner === sessionId ? snapshot?.status ?? null : null;
}
function CodexStatusBadge({ sessionId, useSessions, t }) {
  const preset = useSessions((state) => sessionPreset(state.byId[sessionId]));
  const status = useCodexStatus(String(sessionId), preset === "relay-codex");
  if (preset !== "relay-codex" || status === null) return null;
  if (status.state === "connected") {
    const issue = "questionIssue" in status ? status.questionIssue : void 0;
    const key = issue === "unconfirmed" ? "questionDeliveryUnknown" : issue === "expired" ? "questionExpired" : issue === "unavailable" ? "questionUnavailable" : null;
    return key ? /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { role: "status", title: t(key), className: `${AdvancedDebug_default.statusBadge} ${AdvancedDebug_default.statusError}`, children: [
      /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(LegacyStyles, { name: "AdvancedDebug" }),
      t(key)
    ] }) : null;
  }
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(
    "span",
    {
      className: `${AdvancedDebug_default.statusBadge} ${status.state === "rebind-required" ? AdvancedDebug_default.statusRebind : AdvancedDebug_default.statusError}`,
      title: `${status.message} ${status.action ?? ""}`.trim(),
      "data-codex-status": status.state,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(LegacyStyles, { name: "AdvancedDebug" }),
        t(statusLocaleKey(status))
      ]
    }
  );
}

// src/client/AdvancedDebug.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function AdvancedDebugSection({
  subject,
  ...props
}) {
  if (subject.kind !== "bundle" || subject.pkg.name !== "dsh-codex-relay") return null;
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(AdvancedDebugSectionContent, { ...props });
}
function AdvancedDebugSectionContent({
  useAdvancedDebug,
  setAdvancedDebug,
  t
}) {
  const enabled = useAdvancedDebug((value) => value);
  const codexStatus = useCodexStatus();
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("section", { className: AdvancedDebug_default.section, children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(LegacyStyles, { name: "AdvancedDebug" }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: AdvancedDebug_default.statusRow, "data-codex-status": codexStatus?.state ?? "loading", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: AdvancedDebug_default.statusDot, "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: AdvancedDebug_default.settingCopy, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("strong", { children: [
          t("statusTitle"),
          ": ",
          t(statusLocaleKey(codexStatus))
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: codexStatus === null ? t("statusLoadingDetail") : `${codexStatus.message} ${codexStatus.action ?? ""}`.trim() }),
        codexStatus !== null && /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("code", { children: codexStatus.code })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: AdvancedDebug_default.settingRow, children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: AdvancedDebug_default.settingCopy, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: t("advancedDebug") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("advancedDebugDetail") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { className: AdvancedDebug_default.switch, children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
          "input",
          {
            type: "checkbox",
            role: "switch",
            "aria-label": t("advancedDebug"),
            checked: enabled,
            onChange: (event) => {
              setAdvancedDebug(event.currentTarget.checked);
            }
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { "aria-hidden": "true" })
      ] })
    ] })
  ] });
}
function AdvancedDebugGuard({ useAdvancedDebug }) {
  const enabled = useAdvancedDebug((value) => value);
  const marker = (0, import_react2.useRef)(null);
  (0, import_react2.useLayoutEffect)(() => {
    const header = marker.current?.closest("header");
    if (header === void 0 || header === null) return;
    if (enabled) {
      header.removeAttribute("data-relay-simple-conversation");
    } else {
      const selectChat = () => {
        const chatTab = header.querySelector('[role="tablist"] [role="tab"]');
        if (chatTab?.getAttribute("aria-selected") !== "true") chatTab?.click();
      };
      selectChat();
      header.setAttribute("data-relay-simple-conversation", "true");
      const observer = new MutationObserver(selectChat);
      observer.observe(header, {
        attributes: true,
        attributeFilter: ["aria-selected"],
        childList: true,
        subtree: true
      });
      return () => {
        observer.disconnect();
        header.removeAttribute("data-relay-simple-conversation");
      };
    }
    return () => {
      header.removeAttribute("data-relay-simple-conversation");
    };
  }, [enabled]);
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_jsx_runtime3.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(LegacyStyles, { name: "AdvancedDebug" }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { ref: marker, className: AdvancedDebug_default.marker, "aria-hidden": "true" })
  ] });
}
function HiddenSessionLogAction() {
  return null;
}

// src/client/CodexActivityView.tsx
var import_react6 = require("react");

// .test-deps/node_modules/lucide-react/dist/esm/createLucideIcon.mjs
var import_react5 = require("react");

// .test-deps/node_modules/lucide-react/dist/esm/shared/src/utils/mergeClasses.mjs
var mergeClasses = (...classes) => classes.filter((className, index, array) => {
  return Boolean(className) && className.trim() !== "" && array.indexOf(className) === index;
}).join(" ").trim();

// .test-deps/node_modules/lucide-react/dist/esm/shared/src/utils/toKebabCase.mjs
var toKebabCase = (string) => string.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

// .test-deps/node_modules/lucide-react/dist/esm/shared/src/utils/toCamelCase.mjs
var toCamelCase = (string) => string.replace(
  /^([A-Z])|[\s-_]+(\w)/g,
  (match, p1, p2) => p2 ? p2.toUpperCase() : p1.toLowerCase()
);

// .test-deps/node_modules/lucide-react/dist/esm/shared/src/utils/toPascalCase.mjs
var toPascalCase = (string) => {
  const camelCase = toCamelCase(string);
  return camelCase.charAt(0).toUpperCase() + camelCase.slice(1);
};

// .test-deps/node_modules/lucide-react/dist/esm/Icon.mjs
var import_react4 = require("react");

// .test-deps/node_modules/lucide-react/dist/esm/defaultAttributes.mjs
var defaultAttributes = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round",
  strokeLinejoin: "round"
};

// .test-deps/node_modules/lucide-react/dist/esm/shared/src/utils/hasA11yProp.mjs
var hasA11yProp = (props) => {
  for (const prop in props) {
    if (prop.startsWith("aria-") || prop === "role" || prop === "title") {
      return true;
    }
  }
  return false;
};

// .test-deps/node_modules/lucide-react/dist/esm/context.mjs
var import_react3 = require("react");
var LucideContext = (0, import_react3.createContext)({});
var useLucideContext = () => (0, import_react3.useContext)(LucideContext);

// .test-deps/node_modules/lucide-react/dist/esm/Icon.mjs
var Icon = (0, import_react4.forwardRef)(
  ({ color, size, strokeWidth, absoluteStrokeWidth, className = "", children, iconNode, ...rest }, ref) => {
    const {
      size: contextSize = 24,
      strokeWidth: contextStrokeWidth = 2,
      absoluteStrokeWidth: contextAbsoluteStrokeWidth = false,
      color: contextColor = "currentColor",
      className: contextClass = ""
    } = useLucideContext() ?? {};
    const calculatedStrokeWidth = absoluteStrokeWidth ?? contextAbsoluteStrokeWidth ? Number(strokeWidth ?? contextStrokeWidth) * 24 / Number(size ?? contextSize) : strokeWidth ?? contextStrokeWidth;
    return (0, import_react4.createElement)(
      "svg",
      {
        ref,
        ...defaultAttributes,
        width: size ?? contextSize ?? defaultAttributes.width,
        height: size ?? contextSize ?? defaultAttributes.height,
        stroke: color ?? contextColor,
        strokeWidth: calculatedStrokeWidth,
        className: mergeClasses("lucide", contextClass, className),
        ...!children && !hasA11yProp(rest) && { "aria-hidden": "true" },
        ...rest
      },
      [
        ...iconNode.map(([tag, attrs]) => (0, import_react4.createElement)(tag, attrs)),
        ...Array.isArray(children) ? children : [children]
      ]
    );
  }
);

// .test-deps/node_modules/lucide-react/dist/esm/createLucideIcon.mjs
var createLucideIcon = (iconName, iconNode) => {
  const Component = (0, import_react5.forwardRef)(
    ({ className, ...props }, ref) => (0, import_react5.createElement)(Icon, {
      ref,
      iconNode,
      className: mergeClasses(
        `lucide-${toKebabCase(toPascalCase(iconName))}`,
        `lucide-${iconName}`,
        className
      ),
      ...props
    })
  );
  Component.displayName = toPascalCase(iconName);
  return Component;
};

// .test-deps/node_modules/lucide-react/dist/esm/icons/activity.mjs
var __iconNode = [
  [
    "path",
    {
      d: "M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2",
      key: "169zse"
    }
  ]
];
var Activity = createLucideIcon("activity", __iconNode);

// .test-deps/node_modules/lucide-react/dist/esm/icons/book-open.mjs
var __iconNode2 = [
  ["path", { d: "M12 5v16", key: "1f6ucr" }],
  [
    "path",
    {
      d: "M20.001 19A2 2 0 0022 17V5a2 2 0 00-1.999-2L16 3.002A5 5 0 0012 5a5 5 0 00-4-2H4a2 2 0 00-2 2v12a2 2 0 001.999 2H8a5 5 0 014 2 5 5 0 014-2z",
      key: "1fyvmf"
    }
  ]
];
var BookOpen = createLucideIcon("book-open", __iconNode2);

// .test-deps/node_modules/lucide-react/dist/esm/icons/chevron-left.mjs
var __iconNode3 = [["path", { d: "m15 18-6-6 6-6", key: "1wnfg3" }]];
var ChevronLeft = createLucideIcon("chevron-left", __iconNode3);

// .test-deps/node_modules/lucide-react/dist/esm/icons/chevron-right.mjs
var __iconNode4 = [["path", { d: "m9 18 6-6-6-6", key: "mthhwq" }]];
var ChevronRight = createLucideIcon("chevron-right", __iconNode4);

// .test-deps/node_modules/lucide-react/dist/esm/icons/file-pen-line.mjs
var __iconNode5 = [
  [
    "path",
    {
      d: "M14.364 13.634a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506l4.013-4.009a1 1 0 0 0-3.004-3.004z",
      key: "ukzhwg"
    }
  ],
  ["path", { d: "M14.487 7.858A1 1 0 0 1 14 7V2", key: "1klhew" }],
  [
    "path",
    {
      d: "M20 19.645V20a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l2.516 2.516",
      key: "rxaxab"
    }
  ],
  ["path", { d: "M8 18h1", key: "13wk12" }]
];
var FilePenLine = createLucideIcon("file-pen-line", __iconNode5);

// .test-deps/node_modules/lucide-react/dist/esm/icons/file-text.mjs
var __iconNode6 = [
  [
    "path",
    {
      d: "M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z",
      key: "1oefj6"
    }
  ],
  ["path", { d: "M14 2v5a1 1 0 0 0 1 1h5", key: "wfsgrz" }],
  ["path", { d: "M10 9H8", key: "b1mrlr" }],
  ["path", { d: "M16 13H8", key: "t4e002" }],
  ["path", { d: "M16 17H8", key: "z1uh3a" }]
];
var FileText = createLucideIcon("file-text", __iconNode6);

// .test-deps/node_modules/lucide-react/dist/esm/icons/files.mjs
var __iconNode7 = [
  ["path", { d: "M15 2h-4a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2V8", key: "14sh0y" }],
  [
    "path",
    {
      d: "M16.706 2.706A2.4 2.4 0 0 0 15 2v5a1 1 0 0 0 1 1h5a2.4 2.4 0 0 0-.706-1.706z",
      key: "1970lx"
    }
  ],
  ["path", { d: "M5 7a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h8a2 2 0 0 0 1.732-1", key: "l4dndm" }]
];
var Files = createLucideIcon("files", __iconNode7);

// .test-deps/node_modules/lucide-react/dist/esm/icons/folder-open.mjs
var __iconNode8 = [
  [
    "path",
    {
      d: "m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2",
      key: "usdka0"
    }
  ]
];
var FolderOpen = createLucideIcon("folder-open", __iconNode8);

// .test-deps/node_modules/lucide-react/dist/esm/icons/image.mjs
var __iconNode9 = [
  ["rect", { width: "18", height: "18", x: "3", y: "3", rx: "2", ry: "2", key: "1m3agn" }],
  ["circle", { cx: "9", cy: "9", r: "2", key: "af1f0g" }],
  ["path", { d: "m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21", key: "1xmnt7" }]
];
var Image = createLucideIcon("image", __iconNode9);

// .test-deps/node_modules/lucide-react/dist/esm/icons/list-checks.mjs
var __iconNode10 = [
  ["path", { d: "M13 5h8", key: "a7qcls" }],
  ["path", { d: "M13 12h8", key: "h98zly" }],
  ["path", { d: "M13 19h8", key: "c3s6r1" }],
  ["path", { d: "m3 17 2 2 4-4", key: "1jhpwq" }],
  ["path", { d: "m3 7 2 2 4-4", key: "1obspn" }]
];
var ListChecks = createLucideIcon("list-checks", __iconNode10);

// .test-deps/node_modules/lucide-react/dist/esm/icons/minus.mjs
var __iconNode11 = [["path", { d: "M5 12h14", key: "1ays0h" }]];
var Minus = createLucideIcon("minus", __iconNode11);

// .test-deps/node_modules/lucide-react/dist/esm/icons/plus.mjs
var __iconNode12 = [
  ["path", { d: "M5 12h14", key: "1ays0h" }],
  ["path", { d: "M12 5v14", key: "s699le" }]
];
var Plus = createLucideIcon("plus", __iconNode12);

// .test-deps/node_modules/lucide-react/dist/esm/icons/refresh-cw.mjs
var __iconNode13 = [
  ["path", { d: "M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8", key: "v9h5vc" }],
  ["path", { d: "M21 3v5h-5", key: "1q7to0" }],
  ["path", { d: "M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16", key: "3uifl3" }],
  ["path", { d: "M8 16H3v5", key: "1cv678" }]
];
var RefreshCw = createLucideIcon("refresh-cw", __iconNode13);

// .test-deps/node_modules/lucide-react/dist/esm/icons/search.mjs
var __iconNode14 = [
  ["path", { d: "m21 21-4.34-4.34", key: "14j7rj" }],
  ["circle", { cx: "11", cy: "11", r: "8", key: "4ej97u" }]
];
var Search = createLucideIcon("search", __iconNode14);

// .test-deps/node_modules/lucide-react/dist/esm/icons/terminal.mjs
var __iconNode15 = [
  ["path", { d: "M12 19h8", key: "baeox8" }],
  ["path", { d: "m4 17 6-6-6-6", key: "1yngyt" }]
];
var Terminal = createLucideIcon("terminal", __iconNode15);

// .test-deps/node_modules/lucide-react/dist/esm/icons/wrench.mjs
var __iconNode16 = [
  [
    "path",
    {
      d: "M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.106-3.105c.32-.322.863-.22.983.218a6 6 0 0 1-8.259 7.057l-7.91 7.91a1 1 0 0 1-2.999-3l7.91-7.91a6 6 0 0 1 7.057-8.259c.438.12.54.662.219.984z",
      key: "1ngwbx"
    }
  ]
];
var Wrench = createLucideIcon("wrench", __iconNode16);

// .test-deps/node_modules/lucide-react/dist/esm/icons/x.mjs
var __iconNode17 = [
  ["path", { d: "M18 6 6 18", key: "1bl5f8" }],
  ["path", { d: "m6 6 12 12", key: "d8bk6v" }]
];
var X = createLucideIcon("x", __iconNode17);

// .test-deps/node_modules/lucide-react/dist/esm/icons/zoom-in.mjs
var __iconNode18 = [
  ["circle", { cx: "11", cy: "11", r: "8", key: "4ej97u" }],
  ["line", { x1: "21", x2: "16.65", y1: "21", y2: "16.65", key: "13gj7c" }],
  ["line", { x1: "11", x2: "11", y1: "8", y2: "14", key: "1vmskp" }],
  ["line", { x1: "8", x2: "14", y1: "11", y2: "11", key: "durymu" }]
];
var ZoomIn = createLucideIcon("zoom-in", __iconNode18);

// src/client/CodexActivityView.tsx
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// codex-activity-wire.mjs
var CODEX_ACTIVITY_TOOL = "relay_codex_activity";
function readActivityPayload(value) {
  if (!value || typeof value !== "object" || value.version !== 1 || typeof value.threadId !== "string" || typeof value.turnId !== "string" || typeof value.itemId !== "string" || !["started", "completed"].includes(value.phase)) return null;
  const activity = value.activity;
  if (!activity || typeof activity !== "object" || typeof activity.type !== "string" || typeof activity.title !== "string" || !["running", "completed", "error"].includes(activity.status)) return null;
  for (const key of ["summary", "input", "output", "exitCode", "commandActions"]) {
    if (activity[key] !== void 0 && typeof activity[key] !== "string") return null;
  }
  return value;
}

// codex-activity-labels.mjs
var verbs = {
  read: ["Reading", "Read", "read", "File read"],
  search: ["Searching", "Searched", "search", "Search"],
  listFiles: ["Listing", "Listed", "list", "File listing"],
  command: ["Running", "Ran", "run", "Command"],
  edit: ["Editing", "Edited", "edit", "File edit"],
  image: ["Viewing", "Viewed", "view", "Image view"],
  imageGeneration: ["Generating", "Generated", "generate", "Image generation"],
  webSearch: ["Searching", "Searched", "search", "Web search"],
  tool: ["Using", "Used", "use", "Tool use"],
  plan: ["Updating", "Updated", "update", "Plan update"]
};
function describeActivity(activity) {
  const parts = activityParts(activity);
  const categories = new Set(parts.map((part) => part.category));
  return {
    title: parts.length === 1 ? partTitle(parts[0]) : summarizeParts(parts),
    category: categories.size === 1 ? parts[0].category : "command"
  };
}
function activityParts(activity) {
  const value = activity ?? {};
  const state = activityState(value);
  if (value.type === "commandExecution") {
    const command = commandText(value);
    const actions = commandParts(value.commandActions, command);
    return actions.map((action) => ({ ...action, ...state }));
  }
  const known = {
    fileChange: { category: "edit", subject: value.title === "Edited files" ? "files" : "a file" },
    imageView: { category: "image", subject: "an image" },
    imageGeneration: { category: "imageGeneration", subject: "an image" },
    webSearch: { category: "webSearch", subject: text(value.summary) ? `the web for ${quoted(value.summary)}` : "the web" },
    mcpToolCall: { category: "tool", subject: "a tool", label: value.title === "Used a tool" ? "" : short(value.title, 120) },
    plan: { category: "plan", subject: "the plan" }
  };
  const part = Object.hasOwn(known, value.type) ? known[value.type] : {
    category: "unknown",
    label: short(value.title, 120) || short(humanize(value.type), 120) || "Unknown activity"
  };
  return [{ ...part, ...state }];
}
function activityState(activity) {
  if (activity.status === "running" || activity.status === "error") return { state: activity.status };
  if (activity.status !== "completed") return { state: "unknown" };
  const code = activity.exitCode;
  const numeric = typeof code === "number" ? code : typeof code === "string" && /^-?\d+$/.test(code.trim()) ? Number(code) : NaN;
  if (activity.type === "commandExecution" && Number.isSafeInteger(numeric) && numeric !== 0) {
    return { state: "exited", exitCode: numeric };
  }
  return { state: "completed" };
}
function commandParts(metadata, command) {
  let actions = metadata;
  if (typeof actions === "string") {
    if (!actions.trim()) return simpleCommand(command);
    try {
      actions = JSON.parse(actions);
    } catch {
      return [structuredAction(null, command)];
    }
    if (!Array.isArray(actions)) return [structuredAction(null, command)];
  }
  if (actions == null || Array.isArray(actions) && actions.length === 0) return simpleCommand(command);
  return Array.isArray(actions) ? Array.from(actions, (action) => structuredAction(action, command)) : [structuredAction(null, command)];
}
function structuredAction(action, fallback) {
  if (action?.type === "read") {
    const path = text(action.path);
    const name = text(action.name) || basename(path);
    return { category: "read", subject: name || "files", target: path || name };
  }
  if (action?.type === "search") {
    const query = text(action.query);
    const path = text(action.path);
    return { category: "search", subject: `${query ? `for ${quoted(query)}` : "files"}${path ? ` in ${short(path)}` : ""}` };
  }
  if (action?.type === "listFiles") {
    const path = text(action.path);
    return { category: "listFiles", subject: `files${path ? ` in ${short(path)}` : ""}` };
  }
  return { category: "command", subject: short(text(action?.cmd) || fallback) || "a command" };
}
function commandText(activity) {
  const input = text(activity.input);
  return input ? input.replace(/^\$ /, "") : text(activity.summary);
}
function simpleCommand(command) {
  const fallback = [{ category: "command", subject: short(command) || "a command" }];
  if (!command || !/^[A-Za-z0-9_./:@%+=, \t-]+$/.test(command)) return fallback;
  const [executable, ...args] = command.trim().split(/[ \t]+/);
  if (args.some((arg) => arg.startsWith("="))) return fallback;
  const name = basename(executable);
  if (executable !== name && !["/bin/", "/usr/bin/", "/usr/local/bin/", "/opt/homebrew/bin/"].some((prefix) => executable === `${prefix}${name}`)) return fallback;
  let paths;
  if (name === "cat") {
    paths = operands(args, /^-[nbsvET]+$/);
  } else if (name === "head" || name === "tail") {
    let rest = args;
    if (rest[0] === "-n" || rest[0] === "-c") {
      if (!/^\d+$/.test(rest[1] ?? "")) return fallback;
      rest = rest.slice(2);
    } else if (/^-\d+$/.test(rest[0] ?? "")) rest = rest.slice(1);
    paths = operands(rest, /^-[qv]+$/);
  } else if (name === "sed" && args[0] === "-n" && /^\d+(,\d+)?p$/.test(args[1] ?? "")) {
    paths = operands(args.slice(2));
  } else if (name === "ls") {
    paths = operands(args, /^-[alAh1dFRtSr]+$/);
    return paths ? [listing(paths)] : fallback;
  } else if (name === "rg" && args[0] === "--files") {
    paths = operands(args.slice(1), /^(--hidden|--no-ignore)$/);
    return paths ? [listing(paths)] : fallback;
  } else if (name === "find" && args.length === 3 && args[1] === "-type" && /^[fd]$/.test(args[2])) {
    return args[0].startsWith("-") ? fallback : [listing([args[0]])];
  } else if (name === "rg" || name === "grep") {
    const rest = operands(args, /^-[nilwsvxF]+$/);
    if (!rest?.length || name === "grep" && rest.length < 2) return fallback;
    return [structuredAction({ type: "search", query: rest[0], path: rest.slice(1).join(", ") }, command)];
  }
  return paths?.length && paths.every((path) => !path.endsWith("/") && ![".", ".."].includes(basename(path))) ? paths.map((path) => ({ category: "read", subject: basename(path), target: path })) : fallback;
}
function operands(args, flags = /$a/) {
  const paths = [];
  let literal = false;
  for (const arg of args) {
    if (!literal && arg === "--") {
      literal = true;
      continue;
    }
    if (!literal && flags.test(arg)) continue;
    if (!literal && arg.startsWith("-")) return null;
    if (arg === "-") return null;
    paths.push(arg);
  }
  return paths;
}
function listing(paths) {
  return { category: "listFiles", subject: `files${paths.length ? ` in ${short(paths.join(", "))}` : ""}` };
}
function summarizeParts(parts) {
  const groups = /* @__PURE__ */ new Map();
  for (const part of parts) {
    const key = JSON.stringify([part.category, part.state, part.exitCode, part.category === "unknown" ? part.label : null]);
    const group = groups.get(key) ?? [];
    group.push(part);
    groups.set(key, group);
  }
  return [...groups.values()].map((group, index) => {
    const first = group[0];
    const title = partTitle({
      ...first,
      label: first.category === "unknown" ? first.label : void 0,
      subject: groupSubject(group),
      count: group.length
    });
    return index > 0 && first.category !== "unknown" ? title[0].toLowerCase() + title.slice(1) : title;
  }).join(", ");
}
function groupSubject(group) {
  const part = group[0];
  const count = group.length;
  switch (part.category) {
    case "read":
      return group.some((item2) => !item2.target) || new Set(group.map((item2) => item2.target)).size > 1 ? "files" : "a file";
    case "search":
    case "listFiles":
      return "files";
    case "command":
      return count === 1 ? "a command" : "commands";
    case "edit":
      return count === 1 && part.subject === "a file" ? "a file" : "files";
    case "image":
    case "imageGeneration":
      return count === 1 ? "an image" : `${count} images`;
    case "webSearch":
      return "the web";
    case "tool":
      return count === 1 ? "a tool" : "tools";
    case "plan":
      return "the plan";
    default:
      return "";
  }
}
function partTitle(part) {
  if (part.label) {
    const suffix = { running: " (running)", error: " (failed)", unknown: " (status unknown)" }[part.state] ?? "";
    return `${short(part.label, 120)}${part.count > 1 ? ` (${part.count} activities)` : ""}${suffix}`;
  }
  const [present, past, infinitive, neutral] = verbs[part.category];
  const subject = short(part.subject);
  if (part.state === "running") return `${present} ${subject}`;
  if (part.state === "completed") return `${past} ${subject}`;
  if (part.state === "error") return `Failed to ${infinitive} ${subject}`;
  if (part.state === "exited") return `${neutral} exited ${part.exitCode}: ${subject}`;
  return `${neutral} (status unknown): ${subject}`;
}
function basename(path) {
  return path.replace(/\\/g, "/").split("/").filter(Boolean).at(-1) ?? "";
}
function humanize(value) {
  const label = text(value).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ");
  return label ? label[0].toUpperCase() + label.slice(1) : "";
}
function quoted(value) {
  return JSON.stringify(short(value, 60));
}
function short(value, limit = 80) {
  const chars = Array.from(text(value).replace(/[\x00-\x1f\x7f\s]+/g, " ").trim());
  return chars.length > limit ? chars.slice(0, limit - 3).join("") + "..." : chars.join("");
}
function text(value) {
  return typeof value === "string" ? value.trim() : "";
}

// src/client/CodexActivityView.module.css
var CodexActivityView_default = { "activity": "jIHzgW_activity", "detail": "jIHzgW_detail", "detailBlock": "jIHzgW_detailBlock", "detailLabel": "jIHzgW_detailLabel", "footer": "jIHzgW_footer", "provenance": "jIHzgW_provenance", "row": "jIHzgW_row", "summary": "jIHzgW_summary", "title": "jIHzgW_title" };

// src/client/CodexActivityView.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
function dotState(status) {
  if (status === "running") return "ongoing";
  if (status === "error") return "error";
  return "done";
}
function ActivityIcon({ category }) {
  const Icon2 = category === "read" ? BookOpen : category === "search" || category === "webSearch" ? Search : category === "listFiles" ? FolderOpen : category === "edit" ? FilePenLine : category === "image" || category === "imageGeneration" ? Image : category === "plan" ? ListChecks : category === "command" ? Terminal : Wrench;
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(Icon2, { size: 16, strokeWidth: 1.6, "aria-hidden": "true", "data-activity-icon": category });
}
var CodexActivityView = (0, import_react6.memo)(function CodexActivityView2({ node }) {
  const activity = node.data;
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ActivityRow, { activity });
});
function GroupedCodexToolActivityView(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(CodexToolActivityView, { ...props });
}
function CodexToolActivityView({ block }) {
  let payload = "kind" in block && block.meta && typeof block.meta === "object" ? readActivityPayload(block.meta.codexActivity) : null;
  if (payload === null) {
    const args = "kind" in block ? block.call?.argsRaw : block.phase === "start" ? block.argsRaw : void 0;
    try {
      payload = readActivityPayload(JSON.parse(args ?? "null"));
    } catch {
    }
  }
  const activity = payload === null ? { type: "unknown", title: "Codex activity", status: "kind" in block ? block.isError ? "error" : "completed" : "running" } : {
    ...payload.activity,
    ..."kind" in block ? { status: block.isError ? "error" : "completed" } : {},
    provenance: { threadId: payload.threadId, turnId: payload.turnId }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ActivityRow, { activity });
}
function ActivityRow({ activity }) {
  const [open, setOpen] = (0, import_react6.useState)(false);
  const description = describeActivity(activity);
  const expandable = activity.input !== void 0 || activity.output !== void 0 || activity.provenance !== void 0;
  const commandTranscript = activity.type === "commandExecution" ? [activity.input, activity.output].filter((value) => value !== void 0 && value !== "").join("\n\n") : void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: CodexActivityView_default.activity, "data-codex-activity": activity.type, "data-status": activity.status, title: description.title, children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(LegacyStyles, { name: "CodexActivityView" }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      import_dsh_client_ui_primitives.DisclosureRow,
      {
        icon: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(ActivityIcon, { category: description.category }),
        title: description.title,
        titleClassName: CodexActivityView_default.title,
        rowClassName: CodexActivityView_default.row,
        open,
        expandable,
        onToggle: () => {
          setOpen((value) => !value);
        },
        expandOnRowClick: true,
        collapsedContent: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: CodexActivityView_default.summary, children: activity.status !== "completed" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives.StateDot, { state: dotState(activity.status), size: 8 }) : null }),
        children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: CodexActivityView_default.detail, children: [
          activity.provenance !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
            "div",
            {
              className: CodexActivityView_default.provenance,
              title: `Codex App Server \xB7 Thread ${activity.provenance.threadId} \xB7 Turn ${activity.provenance.turnId}`,
              children: [
                "Codex App Server \xB7 Thread ",
                shortId(activity.provenance.threadId),
                " \xB7 Turn ",
                shortId(activity.provenance.turnId)
              ]
            }
          ) : null,
          commandTranscript !== void 0 && commandTranscript !== "" ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(DetailBlock, { label: "Shell", text: commandTranscript }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
            activity.input !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(DetailBlock, { label: "Input", text: activity.input }) : null,
            activity.output !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(DetailBlock, { label: "Output", text: activity.output }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: CodexActivityView_default.footer, children: [
            activity.exitCode !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { children: [
              "exit ",
              activity.exitCode
            ] }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", {}),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: statusLabel(activity.status) })
          ] })
        ] })
      }
    )
  ] });
}
function DetailBlock({ label, text: text3 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("section", { className: CodexActivityView_default.detailBlock, children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: CodexActivityView_default.detailLabel, children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("pre", { children: text3 })
  ] });
}
function statusLabel(status) {
  if (status === "running") return "Running";
  if (status === "error") return "Failed";
  return "Success";
}
function shortId(value) {
  return value.length > 15 ? `${value.slice(0, 8)}...${value.slice(-4)}` : value;
}

// src/client/process-presentation.tsx
function installProcessPresentation(_ctx, _debug) {
}

// src/client/RelayMedia.tsx
var import_react7 = require("react");

// src/client/media-locales.ts
var zh = {
  loading: "\u6B63\u5728\u8F7D\u5165\u9644\u4EF6\u2026",
  unavailable: "\u9644\u4EF6\u6682\u4E0D\u53EF\u7528",
  image: "\u56FE\u7247",
  file: "\u6587\u4EF6",
  attachments: "\u9644\u4EF6",
  shortcuts: "\u2190 \u2192 \u5207\u6362 \xB7 \u6EDA\u8F6E\u6216 + \u2212 \u7F29\u653E \xB7 \u62D6\u52A8\u5E73\u79FB \xB7 0 \u9002\u5E94\u7A97\u53E3 \xB7 Esc \u5173\u95ED",
  expand: "\u5C55\u5F00\u5168\u90E8",
  collapse: "\u6536\u8D77",
  failed: "\u672A\u8F7D\u5165",
  browse: "\u6D4F\u89C8\u4E0E\u7F29\u653E",
  zoom: "\u67E5\u770B\u5927\u56FE",
  previous: "\u4E0A\u4E00\u5F20",
  next: "\u4E0B\u4E00\u5F20",
  close: "\u5173\u95ED",
  zoomIn: "\u653E\u5927",
  zoomOut: "\u7F29\u5C0F",
  fit: "\u9002\u5E94\u7A97\u53E3",
  original: "\u539F\u56FE",
  save: "\u53E6\u5B58\u4E3A",
  download: "\u4E0B\u8F7D",
  copy: "\u590D\u5236\u56FE\u7247",
  copied: "\u5DF2\u590D\u5236\u56FE\u7247",
  saved: "\u5DF2\u4FDD\u5B58",
  requested: "\u5DF2\u8BF7\u6C42\u4E0B\u8F7D",
  busy: "\u5904\u7406\u4E2D\u2026",
  open: "\u5728\u4FA7\u680F\u6253\u5F00",
  reveal: "\u6253\u5F00\u6240\u5728\u76EE\u5F55",
  revealed: "\u5DF2\u6253\u5F00\u6240\u5728\u76EE\u5F55",
  actionFailed: "\u64CD\u4F5C\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  loadFailed: "\u56FE\u7247\u8F7D\u5165\u5931\u8D25",
  retry: "\u91CD\u8BD5",
  retrying: "\u6B63\u5728\u91CD\u8BD5\u2026",
  retryFailed: "\u91CD\u8BD5\u5931\u8D25",
  restored: "\u5DF2\u6062\u590D",
  MISSING: "\u627E\u4E0D\u5230\u6587\u4EF6",
  detailMISSING: "\u6587\u4EF6\u53EF\u80FD\u5DF2\u79FB\u52A8\u6216\u5220\u9664\u3002\u5C06\u6587\u4EF6\u653E\u56DE\u539F\u4F4D\u7F6E\u540E\u518D\u8BD5\u3002",
  OUTSIDE: "\u4E0D\u5728\u5141\u8BB8\u8303\u56F4\u5185",
  detailOUTSIDE: "\u8BF7\u5C06\u6587\u4EF6\u653E\u5230\u5F53\u524D\u4F1A\u8BDD\u5141\u8BB8\u8BBF\u95EE\u7684\u4F4D\u7F6E\uFF0C\u518D\u91CD\u65B0\u63D0\u4EA4\u3002",
  INVALID_PATH: "\u8DEF\u5F84\u65E0\u6548",
  detailINVALID_PATH: "\u65E0\u6CD5\u5C06\u8DEF\u5F84\u89E3\u6790\u4E3A\u5B89\u5168\u7684\u672C\u673A\u6587\u4EF6\u3002\u8BF7\u68C0\u67E5\u8DEF\u5F84\u548C\u6587\u4EF6\u540D\u3002",
  ACCESS: "\u65E0\u6CD5\u8BFB\u53D6\u6587\u4EF6",
  detailACCESS: "\u8BF7\u68C0\u67E5\u6587\u4EF6\u7684\u8BFB\u53D6\u6743\u9650\uFF0C\u4EE5\u53CA\u6587\u4EF6\u6240\u5728\u7684\u78C1\u76D8\u6216\u5DE5\u4F5C\u533A\u662F\u5426\u53EF\u7528\u3002",
  UNSUPPORTED: "\u4E0D\u652F\u6301\u6B64\u683C\u5F0F",
  detailUNSUPPORTED: "\u8BF7\u66F4\u6362\u6587\u4EF6\u683C\u5F0F\u3002\u56FE\u7247\u652F\u6301 PNG\u3001JPEG\u3001GIF \u548C WebP\u3002",
  TOO_LARGE: "\u8D85\u51FA\u5927\u5C0F\u9650\u5236",
  detailTOO_LARGE: "\u8BF7\u51CF\u5C0F\u6587\u4EF6\u5927\u5C0F\u3001\u56FE\u7247\u5C3A\u5BF8\u6216\u5355\u6B21\u63D0\u4EA4\u7684\u9644\u4EF6\u6570\u91CF\u3002",
  INVALID_DATA: "\u6570\u636E\u65E0\u6548",
  detailINVALID_DATA: "\u6570\u636E\u4E0D\u5B8C\u6574\u6216\u65E0\u6CD5\u89E3\u7801\u3002\u8BF7\u91CD\u65B0\u5BFC\u51FA\u6587\u4EF6\u5E76\u68C0\u67E5\u5185\u5BB9\u3002",
  REJECTED: "\u9644\u4EF6\u672A\u901A\u8FC7\u68C0\u67E5",
  detailREJECTED: "\u5BBF\u4E3B\u672A\u63A5\u53D7\u6B64\u9644\u4EF6\u3002\u8BF7\u68C0\u67E5\u6587\u4EF6\u7C7B\u578B\u3001\u5927\u5C0F\u548C\u5185\u5BB9\u3002",
  UNAVAILABLE: "\u9644\u4EF6\u6682\u4E0D\u53EF\u7528",
  detailUNAVAILABLE: "\u8BF7\u68C0\u67E5\u539F\u59CB\u6587\u4EF6\u548C\u8FDE\u63A5\u3002\u82E5\u65E0\u6CD5\u91CD\u8BD5\uFF0C\u8BF7\u91CD\u65B0\u63D0\u4EA4\u6587\u4EF6\u3002"
};
var en = {
  loading: "Loading attachments\u2026",
  unavailable: "Attachment unavailable",
  image: "Image",
  file: "File",
  attachments: "Attachments",
  shortcuts: "\u2190 \u2192 Switch \xB7 Wheel or + \u2212 Zoom \xB7 Drag to pan \xB7 0 Fit \xB7 Esc Close",
  expand: "Show all",
  collapse: "Show fewer",
  failed: "Unavailable",
  browse: "Browse and zoom",
  zoom: "Enlarge image",
  previous: "Previous image",
  next: "Next image",
  close: "Close",
  zoomIn: "Zoom in",
  zoomOut: "Zoom out",
  fit: "Fit to window",
  original: "Original",
  save: "Save as",
  download: "Download",
  copy: "Copy image",
  copied: "Image copied",
  saved: "Saved",
  requested: "Download requested",
  busy: "Working\u2026",
  open: "Open in sidebar",
  reveal: "Show in folder",
  revealed: "Folder opened",
  actionFailed: "Action failed. Try again.",
  loadFailed: "Image failed to load",
  retry: "Retry",
  retrying: "Retrying\u2026",
  retryFailed: "Retry failed",
  restored: "Restored",
  MISSING: "File not found",
  detailMISSING: "The file may have moved or been deleted. Restore it to the original location and try again.",
  OUTSIDE: "Outside the allowed location",
  detailOUTSIDE: "Move the file to a location this session can access, then submit it again.",
  INVALID_PATH: "Invalid path",
  detailINVALID_PATH: "The path cannot be resolved to a safe local file. Check the path and filename.",
  ACCESS: "Cannot read the file",
  detailACCESS: "Check read permissions and whether the drive or workspace is available.",
  UNSUPPORTED: "Unsupported format",
  detailUNSUPPORTED: "Change the file format. Supported images are PNG, JPEG, GIF and WebP.",
  TOO_LARGE: "Size limit exceeded",
  detailTOO_LARGE: "Reduce the file size, image dimensions or number of attachments per request.",
  INVALID_DATA: "Invalid data",
  detailINVALID_DATA: "The data is incomplete or cannot be decoded. Export the file again and check its contents.",
  REJECTED: "Attachment rejected",
  detailREJECTED: "The host did not accept this attachment. Check its type, size and contents.",
  UNAVAILABLE: "Attachment unavailable",
  detailUNAVAILABLE: "Check the source file and connection. If retry is unavailable, submit the file again."
};

// legacy-preview.mjs
function legacyGroup(event) {
  if (event?.type !== "assistant/message" || event.surfaceOp !== "append" || !Number.isSafeInteger(event.seq) || event.seq < 0) return null;
  const message = event.data?.message, source2 = message?.source;
  const replay = source2?.replayState?.response ?? source2?.replayState;
  if (source2?.kind !== "model" || source2.provider !== "relay-codex" || typeof replay?.threadId !== "string" || !replay.threadId || typeof replay.turnId !== "string" || !replay.turnId || !Array.isArray(message.content)) return null;
  const entries = [];
  for (const [i, block] of message.content.entries()) {
    if (block?.type !== "text" || typeof block.text !== "string" || block.text.length > 300) continue;
    const name = /^Image preview unavailable: ([^\x00-\x1f\x7f\\/]{1,255})\.$/.exec(block.text)?.[1];
    if (name) entries.push({ kind: "image", reason: "UNAVAILABLE", name, retry: `legacy:${event.seq}:${i}` });
  }
  return entries.length ? { v: 1, threadId: replay.threadId, turnId: replay.turnId, entries } : null;
}

// src/client/relay-media-node.tsx
var mediaNode = "relay-codex-media";
function isRelayResult(id2, meta) {
  const group = meta?.relayMedia;
  return typeof id2 === "string" && /^(?:relay-media:.+|codex:.+:media:call|codex-media:.+:call)$/.test(id2) && group?.v === 1 && Array.isArray(group.entries) && group.entries.length > 0;
}
function blockOf(event) {
  if (event.type === "assistant/message") {
    const relayMedia = legacyGroup(event);
    return relayMedia ? { callId: `legacy:${event.seq}`, meta: { relayMedia }, content: [] } : null;
  }
  if (event.type !== "tool/result" || event.surfaceOp !== "append") return null;
  const { message, meta } = event.data;
  const callId = message?.source?.callId;
  return isRelayResult(callId, meta) ? { callId, meta, content: message.content } : null;
}
var mediaDefinition = {
  kind: mediaNode,
  target: "chat",
  match: (event) => {
    if (event.type !== "tool/result" && event.type !== "assistant/message") return null;
    const block = blockOf(event);
    if (!block) return null;
    const { threadId, turnId } = block.meta.relayMedia;
    const id2 = Number.isSafeInteger(event.data.turn) && typeof threadId === "string" && typeof turnId === "string" ? JSON.stringify([event.data.turn, threadId, turnId]) : block.callId;
    return { id: id2, role: "start" };
  },
  start: (_, { event }) => {
    const block = blockOf(event);
    return { blocks: block ? [block] : [] };
  },
  update: ({ state }, { event }) => {
    const next = blockOf(event);
    if (!next || state.blocks.some((block) => block.callId === next.callId)) return state;
    return { blocks: [...state.blocks, next] };
  },
  buildViewNode(context) {
    if (!context.start || !context.state) return null;
    return {
      key: context.key,
      kind: mediaNode,
      id: context.id,
      target: "chat",
      anchorSeq: context.start.event.seq,
      location: context.start.location,
      visibility: "visible",
      groupTree: "turn",
      data: context.state
    };
  }
};

// src/client/RelayMedia.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
var namespace = "relay.codex.media";
var channel = "/relay-codex-media";
var tool = "relay_codex_media";
function installRelayMedia(ctx) {
  ctx.effect(() => ctx.locale.register(namespace, { zh, en }), "relay-codex: media labels");
  const events = ctx.get("uiConversation")?.events;
  let cacheLane = Promise.resolve();
  const mediaCall = (method, payload, signal) => {
    const request = () => {
      signal.throwIfAborted();
      return ctx.connection.rpc.call(channel, method, payload, signal);
    };
    if (method !== "cached") return request();
    const result = cacheLane.then(request);
    cacheLane = result.then(() => {
    }, () => {
    });
    return result;
  };
  const inject2 = () => {
    const remote = ctx.get("remote");
    const revealMedia = remote?.desktopFiles?.open === void 0 ? remote?.session?.openWorkspacePath === void 0 ? void 0 : async (path) => (await remote.session.openWorkspacePath({ path, action: "reveal" })).ok : async (path) => (await remote.desktopFiles.open({ path, action: "reveal" })).ok;
    return {
      mediaCall,
      mediaFiles: ctx.get("fileActions"),
      revealMedia,
      turnMedia: !!events
    };
  };
  if (events) {
    events.register(mediaDefinition);
    ctx.slots.inject("conversation.chat.node", () => ctx.slots.register({
      name: "conversation.chat.node",
      key: mediaNode,
      locale: namespace,
      inject: inject2
    }, RelayMediaTurn));
  }
  ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
    name: "tool.call.toolview",
    key: tool,
    locale: namespace,
    inject: inject2
  }, RelayMedia));
}
var reasons = ["MISSING", "OUTSIDE", "INVALID_PATH", "ACCESS", "UNSUPPORTED", "TOO_LARGE", "INVALID_DATA", "REJECTED", "UNAVAILABLE"];
var reasonOf = (value) => reasons.find((code) => code === value) ?? "UNAVAILABLE";
var record = (value) => !!value && typeof value === "object" && !Array.isArray(value);
var positive = (value) => Number.isSafeInteger(value) && Number(value) > 0;
function isImage(value) {
  if (!record(value) || typeof value.attachmentId !== "string" || !value.attachmentId || typeof value.mediaType !== "string" || !/^image\/(png|jpeg|gif|webp)$/.test(value.mediaType) || !positive(value.bytes) || !positive(value.width) || !positive(value.height) || value.name !== void 0 && typeof value.name !== "string") return false;
  const original = value.originalDimensions;
  return original === void 0 || record(original) && positive(original.width) && positive(original.height);
}
function hostPath(path) {
  if (typeof path !== "string" || path.length > 32767) return;
  const root = /^(?:[a-z]:\\|\\\\wsl(?:\.localhost|\$)\\[^\\/:*?"<>|\x00-\x1f]+\\)/i.exec(path);
  if (!root || path.slice(root[0].length).split("\\").some((part) => !part || /[ .]$|[/:*?"<>|\x00-\x1f]|^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part))) return;
  return path;
}
function item(entry, slot, image) {
  if (!record(entry) || entry.kind !== "image" && entry.kind !== "file" || typeof entry.name !== "string") {
    return { slot, name: "", kind: "file", reason: "UNAVAILABLE" };
  }
  const row = {
    slot,
    kind: entry.kind,
    name: entry.name.slice(0, 512),
    description: typeof entry.description === "string" ? entry.description.slice(0, 2e3) : void 0,
    bytes: typeof entry.bytes === "number" && Number.isSafeInteger(entry.bytes) && entry.bytes >= 0 ? entry.bytes : void 0
  };
  if (entry.reason !== void 0) {
    const token = typeof entry.retry === "string" && /^(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|legacy:\d{1,12}:\d{1,7})$/.test(entry.retry) ? entry.retry : void 0;
    return { ...row, reason: reasonOf(entry.reason), token };
  }
  const path = hostPath(entry.path);
  if (entry.kind === "file") return path ? { ...row, path } : { ...row, reason: "INVALID_PATH" };
  return isImage(image) ? { ...row, path, image } : { ...row, reason: "UNAVAILABLE" };
}
function mediaItems(block) {
  const meta = record(block.meta) && block.meta.relayMedia;
  if (!record(meta) || meta.v !== 1 || !Array.isArray(meta.entries)) return [];
  const images = Array.isArray(block.content) ? block.content.filter((p) => record(p) && p.type === "image") : [];
  return meta.entries.map((entry, index) => item(
    entry,
    `${block.callId}:${index}`,
    Number.isSafeInteger(entry?.index) ? images[entry.index]?.attachment : void 0
  ));
}
function recovered(original, reply) {
  const failure2 = (reason) => ({ ...original, reason: reasonOf(reason) });
  if (!record(reply) || reply.ok !== true || !record(reply.value)) return failure2(record(reply) && reply.reason);
  const { entry, image, preview } = reply.value;
  const result = item(entry, original.slot, image);
  if (result.reason || result.kind !== original.kind) return failure2(result.reason);
  if (preview !== void 0) {
    if (!result.image || typeof preview !== "string" || !preview.startsWith(`data:${result.image.mediaType};base64,`) || !/^[A-Za-z0-9+/]+=*$/u.test(preview.slice(preview.indexOf(",") + 1))) return failure2("INVALID_DATA");
    result.preview = preview;
  }
  return { ...result, restored: true };
}
function useRepairs(initial, { sessionId, mediaCall }) {
  const [changes, setChanges] = (0, import_react7.useState)({});
  const [pending, setPending] = (0, import_react7.useState)(() => /* @__PURE__ */ new Set());
  const attempts = (0, import_react7.useRef)(/* @__PURE__ */ new Map());
  const checked = (0, import_react7.useRef)(/* @__PURE__ */ new Set());
  const reads = (0, import_react7.useRef)(void 0);
  const update = (row) => setChanges((previous) => ({ ...previous, [row.slot]: row }));
  (0, import_react7.useEffect)(() => {
    const requests = attempts.current;
    const controller = reads.current = new AbortController();
    checked.current.clear();
    return () => {
      controller.abort();
      for (const request of requests.values()) request.abort();
    };
  }, []);
  (0, import_react7.useEffect)(() => {
    if (!sessionId) return;
    const { signal } = reads.current;
    const unchecked = /* @__PURE__ */ new Map();
    for (const row of initial) {
      if (!row.token || checked.current.has(row.token)) continue;
      checked.current.add(row.token);
      unchecked.set(row.token, row);
    }
    const all = [...unchecked.keys()];
    async function readCache(tokens) {
      const reply = await mediaCall("restored", { sessionId, tokens }, signal);
      if (!record(reply) || reply.ok !== true || !record(reply.value) || !Array.isArray(reply.value.tokens)) return;
      const hits = new Set(reply.value.tokens);
      for (const token of tokens) {
        if (signal.aborted) return;
        const row = unchecked.get(token);
        if (!hits.has(token) || attempts.current.has(row.slot)) continue;
        try {
          const result = recovered(row, await mediaCall("cached", { sessionId, token }, signal));
          if (!signal.aborted && result.restored && !attempts.current.has(row.slot)) update(result);
        } catch {
        }
      }
    }
    if (all.length) void (async () => {
      for (let i = 0; i < all.length && !signal.aborted; i += 128) await readCache(all.slice(i, i + 128)).catch(() => {
      });
    })();
  }, [initial, sessionId, mediaCall]);
  async function retry(row) {
    if (!sessionId || !row.token || pending.has(row.slot)) return;
    const request = new AbortController();
    attempts.current.set(row.slot, request);
    setPending((current) => new Set(current).add(row.slot));
    try {
      const reply = await mediaCall("retry", { sessionId, token: row.token }, request.signal);
      if (!request.signal.aborted) update(recovered(row, reply));
    } catch {
      if (!request.signal.aborted) update({ ...row, reason: "UNAVAILABLE" });
    } finally {
      if (!request.signal.aborted) setPending((current) => {
        const next = new Set(current);
        next.delete(row.slot);
        return next;
      });
    }
  }
  return { rows: initial.map((row) => changes[row.slot] ?? row), retry, pending, changes };
}
function facts(row, t) {
  const img = row.image, original = img?.originalDimensions, bytes = img?.bytes ?? row.bytes;
  return [
    img && `${img.width} \xD7 ${img.height}`,
    original && `${t("original")} ${original.width} \xD7 ${original.height}`,
    bytes === void 0 ? "" : bytes < 1024 ? `${bytes} B` : bytes < 1048576 ? `${(bytes / 1024).toFixed(1)} KiB` : `${(bytes / 1048576).toFixed(1)} MiB`
  ].filter(Boolean).join(" \xB7 ");
}
function source(row, load) {
  return row.preview ?? load.peek?.(row.image) ?? load(row.image);
}
function Actions({ row, owner }) {
  const { t, mediaFiles, revealMedia, openFile } = owner;
  const [status, setStatus] = (0, import_react7.useState)(null);
  const busy = status === "busy";
  async function run(action) {
    if (busy) return;
    setStatus("busy");
    try {
      if (action === "open" && row.path) {
        openFile(row.path);
        setStatus(null);
        return;
      }
      if (action === "reveal" && row.path) {
        setStatus(await revealMedia?.(row.path) ? "revealed" : "actionFailed");
        return;
      }
      if (!row.image || !mediaFiles) throw Error();
      const { mediaType } = row.image;
      const suffix = mediaType === "image/jpeg" ? "jpg" : mediaType.slice(6);
      const name = mediaType === "image/jpeg" && /\.jpe?g$/i.test(row.name) ? row.name : `${row.name.replace(/\.[^.]+$/, "") || "image"}.${suffix}`;
      const url = source(row, owner.loadImage);
      const file = { url: typeof url === "string" ? url : await url, name, mediaType };
      if (action === "copy") {
        await mediaFiles.copyImage(file);
        setStatus("copied");
        return;
      }
      const result = await mediaFiles.save(file, mediaFiles.canSaveAs ? "saveAs" : "download");
      setStatus(result.status === "cancelled" ? null : result.status);
    } catch {
      setStatus("actionFailed");
    }
  }
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
    row.path ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      "button",
      {
        className: "roy-media-btn roy-media-name",
        title: row.path,
        type: "button",
        disabled: busy,
        "aria-label": `${t("open")}: ${row.name}`,
        onClick: () => void run("open"),
        children: row.name || row.path
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "roy-media-name", title: row.name, children: row.name || t(row.kind) }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: facts(row, t) }),
    row.image && mediaFiles && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { className: "roy-media-btn", type: "button", disabled: busy, onClick: () => void run("save"), children: t(mediaFiles.canSaveAs ? "save" : "download") }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { className: "roy-media-btn", type: "button", disabled: busy, onClick: () => void run("copy"), children: t("copy") })
    ] }),
    row.path && revealMedia && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      "button",
      {
        className: "roy-media-btn",
        type: "button",
        title: t("reveal"),
        "aria-label": `${t("reveal")}: ${row.name}`,
        disabled: busy,
        onClick: () => void run("reveal"),
        children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(FolderOpen, { size: 16 })
      }
    ),
    status && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { role: status === "actionFailed" ? "alert" : "status", children: t(status) })
  ] });
}
function Slide({ row, owner, scale }) {
  const [url, setUrl] = (0, import_react7.useState)();
  const [attempt, setAttempt] = (0, import_react7.useState)(0);
  (0, import_react7.useEffect)(() => {
    let active = true;
    setUrl(void 0);
    Promise.resolve().then(() => source(row, owner.loadImage)).then(
      (src) => {
        if (active) setUrl(src);
      },
      () => {
        if (active) setUrl(null);
      }
    );
    return () => {
      active = false;
    };
  }, [row, owner.loadImage, attempt]);
  if (url === null) return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { role: "alert", children: [
    owner.t("loadFailed"),
    " ",
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      "button",
      {
        type: "button",
        className: "roy-media-btn",
        onClick: () => setAttempt((n) => n + 1),
        children: owner.t("retry")
      }
    )
  ] });
  if (!url) return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { role: "status", children: owner.t("loading") });
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
    "img",
    {
      src: url,
      draggable: false,
      alt: row.name || owner.t("image"),
      onError: () => setUrl(null),
      style: { width: `${scale}%`, height: `${scale}%`, maxWidth: "none", maxHeight: "none", objectFit: "contain", display: "block", margin: "auto" }
    }
  );
}
var clamp = (n) => Math.max(50, Math.min(400, n));
function Viewer({ owner, pictures, selected, select }) {
  const { t } = owner;
  const dialog = (0, import_react7.useRef)(null);
  const [scale, setScale] = (0, import_react7.useState)(100);
  const index = pictures.indexOf(selected);
  const change = (delta) => {
    setScale(100);
    select(pictures[(index + delta + pictures.length) % pictures.length].slot);
  };
  const zoom = (delta) => setScale((n) => clamp(n + delta));
  const close = () => select(null);
  const pane = (0, import_react7.useRef)(null);
  const previous = (0, import_react7.useRef)(100);
  const pointers = (0, import_react7.useRef)(/* @__PURE__ */ new Map());
  (0, import_react7.useLayoutEffect)(() => {
    const el = pane.current;
    const ratio = scale / Math.max(100, previous.current);
    el.scrollLeft = Math.max(0, (el.scrollLeft + el.clientWidth / 2) * ratio - el.clientWidth / 2);
    el.scrollTop = Math.max(0, (el.scrollTop + el.clientHeight / 2) * ratio - el.clientHeight / 2);
    previous.current = scale;
  }, [scale]);
  (0, import_react7.useEffect)(() => {
    const el = pane.current;
    const wheel = (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.deltaY) setScale((n) => clamp(n - Math.sign(event.deltaY) * 10));
    };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", wheel);
      pointers.current.clear();
    };
  }, [selected.slot]);
  function down(event) {
    if (event.button !== 0 || event.target.closest("button")) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  function move(event) {
    const from = pointers.current.get(event.pointerId);
    if (!from) return;
    const to = { x: event.clientX, y: event.clientY };
    pointers.current.set(event.pointerId, to);
    if (pointers.current.size === 1) {
      event.currentTarget.scrollLeft += from.x - to.x;
      event.currentTarget.scrollTop += from.y - to.y;
    } else if (pointers.current.size === 2) {
      const other = [...pointers.current.values()].find((point) => point !== to);
      const distance = Math.hypot(other.x - from.x, other.y - from.y);
      const next = Math.hypot(other.x - to.x, other.y - to.y);
      if (distance > 0) setScale((n) => clamp(Math.round(n * next / distance)));
    }
  }
  const release = (event) => {
    pointers.current.delete(event.pointerId);
  };
  (0, import_react7.useEffect)(() => {
    const el = dialog.current;
    if (typeof el.showModal === "function") el.showModal();
    else el.open = true;
    return () => el.close?.();
  }, []);
  function onKey(event) {
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    switch (event.key) {
      case "Escape":
        close();
        break;
      case "ArrowLeft":
        change(-1);
        break;
      case "ArrowRight":
        change(1);
        break;
      case "+":
      case "=":
        zoom(25);
        break;
      case "-":
        zoom(-25);
        break;
      case "0":
        setScale(100);
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
  }
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
    "dialog",
    {
      className: "roy-media-dialog",
      ref: dialog,
      onKeyDown: onKey,
      "aria-label": t("browse"),
      onCancel: close,
      onClick: (event) => {
        if (event.target === event.currentTarget) close();
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "roy-media-row", children: [
          pictures.length > 1 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "roy-media-btn", "aria-label": t("previous"), onClick: () => change(-1), children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ChevronLeft, { size: 18 }) }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { "aria-live": "polite", children: [
              index + 1,
              " / ",
              pictures.length
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "roy-media-btn", "aria-label": t("next"), onClick: () => change(1), children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ChevronRight, { size: 18 }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "roy-media-btn", "aria-label": t("zoomOut"), disabled: scale <= 50, onClick: () => zoom(-25), children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Minus, { size: 16 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("button", { type: "button", className: "roy-media-btn", title: t("fit"), onClick: () => setScale(100), children: [
            scale,
            "%"
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "roy-media-btn", "aria-label": t("zoomIn"), disabled: scale >= 400, onClick: () => zoom(25), children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Plus, { size: 16 }) }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("small", { children: t("shortcuts") }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "roy-media-btn", style: { marginInlineStart: "auto" }, "aria-label": t("close"), onClick: close, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(X, { size: 18 }) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "div",
          {
            ref: pane,
            className: "roy-media-slide",
            style: { cursor: scale > 100 ? "grab" : "auto" },
            onPointerDown: down,
            onPointerMove: move,
            onPointerUp: release,
            onPointerCancel: release,
            onLostPointerCapture: release,
            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Slide, { owner, row: selected, scale })
          },
          selected.slot
        ),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "roy-media-row", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Actions, { owner, row: selected }, selected.slot) })
      ]
    }
  );
}
function RelayMediaTurn(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Results, { ...props, blocks: props.node.data.blocks }, JSON.stringify([props.sessionId, props.node.id]));
}
function RelayMedia(props) {
  if (props.toolName !== tool) return null;
  if (props.phase !== "result") return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { role: "status", children: props.t("loading") });
  if (props.turnMedia && isRelayResult(props.callId, props.block.meta)) {
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
      props.t("attachments"),
      " \xB7 ",
      mediaItems(props.block).length
    ] });
  }
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Results, { ...props, blocks: [props.block] }, JSON.stringify([props.sessionId, props.callId]));
}
function Results(owner) {
  const { t, blocks, loadImage, renderFactorySlot } = owner;
  const initial = (0, import_react7.useMemo)(() => blocks.flatMap(mediaItems), [blocks]);
  const { rows, retry, pending, changes } = useRepairs(initial, owner);
  const [view, select] = (0, import_react7.useState)(null);
  const pictures = rows.filter((row) => !!row.image);
  const selected = pictures.find((row) => row.slot === view);
  const [expanded, setExpanded] = (0, import_react7.useState)(false);
  const shown = expanded ? rows : rows.slice(0, 4);
  const failures = rows.filter((row) => row.reason).length;
  if (!rows.length) return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { role: "status", children: t("unavailable") });
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("section", { className: "roy-relay-media", children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("style", { children: styles }),
    (pictures.length > 0 || rows.length > 4) && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "roy-media-row", children: [
      pictures.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("button", { className: "roy-media-btn", type: "button", title: t("shortcuts"), onClick: () => select(pictures[0].slot), children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ZoomIn, { size: 16 }),
        t("browse"),
        " \xB7 ",
        pictures.length
      ] }),
      rows.length > 4 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
        "button",
        {
          type: "button",
          className: "roy-media-btn",
          "aria-expanded": expanded,
          onClick: () => setExpanded((value) => !value),
          children: [
            t(expanded ? "collapse" : "expand"),
            " \xB7 ",
            rows.length
          ]
        }
      ),
      rows.length > 4 && failures > 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
        t("failed"),
        " \xB7 ",
        failures
      ] })
    ] }),
    pictures.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "roy-media-gallery", "data-many": pictures.length > 4, children: renderFactorySlot?.("conversation.images.content", {
      align: "start",
      loadImage,
      images: (expanded ? pictures : pictures.slice(0, 4)).map(({ image, name, preview }) => preview ? { preview: { url: preview, name, width: image.width, height: image.height } } : { attachment: image, label: name })
    }) }),
    shown.map((row) => /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { children: [
      row.reason ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "roy-media-row", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "roy-media-name", title: row.name, children: row.name || t(row.kind) }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("details", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("summary", { children: t(row.reason) }),
          t(`detail${row.reason}`),
          " ",
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("code", { children: row.reason })
        ] }),
        row.token && owner.sessionId && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            type: "button",
            className: "roy-media-btn",
            disabled: pending.has(row.slot),
            "aria-label": `${t("retry")}: ${row.name}`,
            onClick: () => void retry(row),
            children: t(pending.has(row.slot) ? "retrying" : "retry")
          }
        ),
        changes[row.slot] && !pending.has(row.slot) && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { role: "alert", children: t("retryFailed") })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "roy-media-row", children: [
        row.image ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            className: "roy-media-btn",
            type: "button",
            title: t("zoom"),
            "aria-label": `${t("zoom")}: ${row.name}`,
            onClick: () => select(row.slot),
            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(ZoomIn, { size: 16 })
          }
        ) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(FileText, { size: 16 }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Actions, { row, owner }),
        row.restored && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { role: "status", children: t("restored") })
      ] }),
      row.description && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { children: row.description })
    ] }, row.slot)),
    selected && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Viewer, { owner, pictures, selected, select })
  ] });
}
var styles = `
.roy-relay-media{display:grid;grid-template-columns:minmax(0,1fr);gap:6px;min-width:0;color:var(--dsw-alias-label-secondary);font-size:13px;line-height:1.5;overflow-wrap:anywhere}
.roy-relay-media .roy-media-row{display:flex;align-items:center;gap:4px 8px;flex-wrap:wrap;min-width:0}
.roy-relay-media .roy-media-btn{display:inline-flex;align-items:center;gap:6px;justify-content:center;min-height:30px;padding:4px 7px;background:none;color:var(--dsw-alias-label-primary);border:0;border-radius:8px;font:inherit;cursor:pointer}
.roy-relay-media .roy-media-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}
.roy-relay-media .roy-media-btn:disabled{opacity:.55;cursor:default}
.roy-relay-media :is(.roy-media-btn,summary):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.roy-relay-media .roy-media-name{display:block;min-width:0;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;text-align:left}
.roy-relay-media button.roy-media-name{color:var(--dsw-alias-brand-primary)}
.roy-relay-media summary{cursor:pointer}
.roy-relay-media :is(summary,[role=alert]){color:var(--dsw-alias-state-error-primary)}
.roy-relay-media .roy-media-dialog[open]{display:grid;grid-template-rows:auto minmax(0,1fr) auto;grid-template-columns:minmax(0,1fr);gap:8px;width:94vw;height:92dvh;padding:12px;margin:auto;box-sizing:border-box;border:1px solid var(--dsw-alias-border-l2);border-radius:16px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary)}
.roy-relay-media .roy-media-dialog::backdrop{background:color-mix(in srgb,var(--dsw-alias-label-primary) 40%,transparent)}
.roy-relay-media .roy-media-gallery[data-many=true]{max-height:150px;overflow:auto;padding:3px}
.roy-relay-media .roy-media-slide{overflow:auto;overscroll-behavior:contain;touch-action:none;user-select:none;border-radius:10px;background:var(--dsw-alias-bg-layer-2)}
`;

// src/client/codex-activity.ts
var codexActivityDefinition = {
  kind: "relay-codex-activity",
  target: "chat",
  match: (event) => event.type === "relay-codex/activity" ? { id: event.data.itemId, role: event.data.phase === "started" ? "start" : "update" } : null,
  start: (_context, match) => {
    if (match.event.type !== "relay-codex/activity") {
      throw new Error("Codex activity start requires relay-codex/activity");
    }
    return {
      ...match.event.data.activity,
      provenance: {
        threadId: match.event.data.threadId,
        turnId: match.event.data.turnId
      }
    };
  },
  update: (context, match) => match.event.type === "relay-codex/activity" ? {
    ...match.event.data.activity,
    provenance: {
      threadId: match.event.data.threadId,
      turnId: match.event.data.turnId
    }
  } : context.state,
  buildViewNode: (context) => {
    if (context.start === void 0 || context.state === void 0) return null;
    return {
      key: context.key,
      kind: "relay-codex-activity",
      id: context.id,
      target: "chat",
      anchorSeq: context.start.event.seq,
      location: context.start.location,
      visibility: "visible",
      data: context.state
    };
  }
};

// src/client/locales.ts
var zh2 = {
  workbenchLanguage: "zh",
  cliVersionTitle: "Codex CLI \u7248\u672C\u4E0E\u66F4\u65B0",
  cliVersionInstalled: "\u78C1\u76D8\u4E0A\u5B9E\u9645\u5B89\u88C5\u7684 CLI \u7248\u672C",
  cliVersionDistribution: "WSL \u53D1\u884C\u7248",
  cliVersionExecutable: "\u5DF2\u89E3\u6790\u7684\u53EF\u6267\u884C\u6587\u4EF6",
  cliVersionLatest: "\u5B98\u65B9\u6700\u65B0\u7A33\u5B9A\u7248",
  cliVersionMethod: "\u68C0\u6D4B\u5230\u7684\u5B89\u88C5\u65B9\u5F0F",
  cliVersionStandalone: "\u72EC\u7ACB\u5B89\u88C5\uFF08standalone\uFF09",
  cliVersionNpm: "npm \u5168\u5C40\u5B89\u88C5",
  cliVersionStandaloneRoot: "\u72EC\u7ACB\u5B89\u88C5\u76EE\u5F55",
  cliVersionPrefix: "\u6B64\u7528\u6237\u7684 npm \u5B89\u88C5\u524D\u7F00",
  cliVersionUnknown: "\u65E0\u6CD5\u786E\u5B9A",
  cliVersionCheck: "\u68C0\u67E5\u66F4\u65B0",
  cliVersionChecking: "\u6B63\u5728\u68C0\u67E5\u5B9E\u9645 CLI\u2026",
  cliVersionInProgress: "\u6B63\u5728\u5347\u7EA7 CLI\u2026",
  cliVersionUpgrade: "\u5347\u7EA7\u2026",
  cliVersionNotNow: "\u6682\u4E0D\u5347\u7EA7",
  cliVersionConfirmTitle: "\u786E\u8BA4\u5347\u7EA7\u6240\u9009 Codex CLI",
  cliVersionConfirm: "\u5C06 {distribution} \u4E2D\u7684 CLI \u4ECE {current} \u5347\u7EA7\u5230\u56FA\u5B9A\u7248\u672C {target}\uFF0C\u4F7F\u7528\u539F\u6709 npm \u524D\u7F00 {prefix}\u3002\u8FD9\u5C06\u4FEE\u6539\u8BE5\u53EF\u6267\u884C\u6587\u4EF6\u6240\u5728\u7684\u5B89\u88C5\u3002",
  cliVersionConfirmStandalone: "\u5728 {distribution} \u4E2D\uFF0C\u4EE5\u5F53\u524D Linux \u7528\u6237\u5C06\u72EC\u7ACB\u5B89\u88C5\u4ECE {current} \u5347\u7EA7\u5230 {target}\u3002\u65B0\u7248\u672C\u5C06\u5B89\u88C5\u5728\u539F\u76EE\u5F55 {prefix}\uFF1B\u5B89\u88C5\u6210\u529F\u540E\uFF0C\u73B0\u6709 CLI \u5165\u53E3\u4F1A\u81EA\u52A8\u5207\u6362\u5230\u8BE5\u7248\u672C\uFF0C\u65E0\u9700\u4FEE\u6539 PATH\u3002",
  cliVersionConfirmUpgrade: "\u786E\u8BA4\u5347\u7EA7\u5230 {target}",
  cliVersionUpgrading: "\u6B63\u5728\u5347\u7EA7\uFF0C\u8BF7\u52FF\u542F\u52A8\u65B0\u7684 Codex \u64CD\u4F5C\u3002\u5173\u95ED\u9762\u677F\u4E0D\u4F1A\u64A4\u56DE\u5DF2\u63D0\u4EA4\u7684\u540E\u53F0\u5347\u7EA7\uFF1B\u8BF7\u5148\u6838\u5BF9\u78C1\u76D8\u7248\u672C\u3002",
  cliVersionUpgradingStandalone: "\u6B63\u5728\u4E0B\u8F7D\u5E76\u5B89\u88C5\u72EC\u7ACB\u7248\uFF0C\u53EF\u80FD\u9700\u8981\u51E0\u5206\u949F\u3002\u8BF7\u4FDD\u6301\u9762\u677F\u6253\u5F00\uFF0C\u4E0D\u8981\u542F\u52A8\u65B0\u7684 Codex \u64CD\u4F5C\u3002\u5173\u95ED\u9762\u677F\u4E0D\u4F1A\u64A4\u56DE\u5DF2\u63D0\u4EA4\u7684\u540E\u53F0\u5347\u7EA7\uFF0C\u8BF7\u5148\u6838\u5BF9\u78C1\u76D8\u7248\u672C\u3002",
  cliVersionUpgraded: "\u5DF2\u91CD\u65B0\u63A2\u6D4B\u5E76\u9A8C\u8BC1\u78C1\u76D8\u4E0A\u7684\u76EE\u6807 CLI \u7248\u672C\u3002\u73B0\u6709 App Server \u4FDD\u6301\u539F\u6837\uFF0C\u4EC5\u540E\u7EED\u65B0\u8FDB\u7A0B\u4F7F\u7528\u65B0\u7248\u672C\u3002\u8BF7\u5728\u7A7A\u95F2\u65F6\u91CD\u65B0\u52A0\u8F7D\u8FDE\u63A5\u6216\u91CD\u542F Harness\uFF0C\u8FD0\u884C\u65F6\u624D\u4F1A\u91C7\u7528\u65B0\u7248\u672C\u3002",
  cliVersionCurrent: "\u5B9E\u9645 CLI \u5DF2\u662F\u5DF2\u68C0\u67E5\u7684\u6700\u65B0\u7A33\u5B9A\u7248\u672C\u3002",
  cliVersionNewer: "\u5B9E\u9645 CLI \u7248\u672C\u9AD8\u4E8E\u5B98\u65B9\u6700\u65B0\u7A33\u5B9A\u7248\uFF1B\u4E0D\u4F1A\u964D\u7EA7\u3002",
  cliVersionUpdateAvailable: "\u6709\u65B0\u7684\u7A33\u5B9A\u7248\u672C\u3002\u53EA\u6709\u660E\u786E\u786E\u8BA4\u76EE\u6807\u7248\u672C\u540E\u624D\u4F1A\u5B89\u88C5\u3002",
  cliVersionManualUpdate: "\u6709\u65B0\u7684\u7A33\u5B9A\u7248\u672C\uFF0C\u4F46\u6B64\u5B89\u88C5\u4E0D\u652F\u6301\u5728\u8FD9\u91CC\u5347\u7EA7\u3002",
  cliVersionUnchecked: "\u5C1A\u672A\u68C0\u67E5\u5B98\u65B9\u6700\u65B0\u7248\u672C\u3002\u6253\u5F00\u9762\u677F\u4E0D\u4F1A\u5B89\u88C5\u6216\u5347\u7EA7 CLI\u3002",
  cliVersionCannotCompare: "\u5DF2\u67E5\u8BE2\u5B98\u65B9\u7248\u672C\uFF0C\u4F46\u65E0\u6CD5\u786E\u5B9A\u5B9E\u9645 CLI \u7248\u672C\uFF0C\u56E0\u6B64\u4E0D\u80FD\u5224\u65AD\u662F\u5426\u5DF2\u662F\u6700\u65B0\u3002",
  cliVersionRegistryFailed: "\u672A\u80FD\u9A8C\u8BC1\u5B98\u65B9\u7A33\u5B9A\u7248\u672C\u6216\u5F53\u524D\u5E73\u53F0\u7684\u53D1\u5E03\u4FE1\u606F\uFF0C\u672A\u6267\u884C\u5B89\u88C5\u3002\u8BF7\u68C0\u67E5\u7F51\u7EDC\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002",
  cliVersionRegistryNotice: "\u300C\u68C0\u67E5\u66F4\u65B0\u300D\u4ECE registry.npmjs.org \u67E5\u8BE2\u5B98\u65B9 @openai/codex \u7A33\u5B9A\u7248\u3002\u63D0\u4F9B\u72EC\u7ACB\u7248\u5347\u7EA7\u524D\uFF0C\u8FD8\u4F1A\u4ECE releases.openai.com \u6838\u5BF9\u5F53\u524D\u5E73\u53F0\u7684\u53D1\u5E03\u4FE1\u606F\u53CA\u9884\u671F\u6821\u9A8C\u503C\u3002\u68C0\u67E5\u4E0D\u4F1A\u4E0B\u8F7D CLI \u5B89\u88C5\u5305\uFF0C\u4E5F\u4E0D\u4F1A\u5B89\u88C5\u3002",
  cliVersionManual: "\u65E0\u6CD5\u786E\u8BA4\u6240\u9009 CLI \u53EF\u901A\u8FC7\u53D7\u652F\u6301\u7684\u65B9\u5F0F\u5347\u7EA7\u3002\u8BF7\u5728\u6B64\u53D1\u884C\u7248\u4E2D\u6309\u539F\u5B89\u88C5\u65B9\u5F0F\u624B\u52A8\u66F4\u65B0\uFF0C\u4E0D\u8981\u5728\u5176\u4ED6\u4F4D\u7F6E\u53E6\u88C5 CLI\u3002",
  cliVersionManualRoot: "\u5F53\u524D Linux \u7528\u6237\u4E3A root \u6216\u5B58\u5728 sudo \u7528\u6237\u5207\u6362\u3002\u8BF7\u7531\u539F\u5B89\u88C5\u7528\u6237\u624B\u52A8\u66F4\u65B0\uFF1B\u6B64\u5904\u4E0D\u4F1A\u8FD0\u884C sudo \u6216\u6539\u7528\u5176\u4ED6\u7528\u6237\u3002",
  cliVersionManualPermissions: "\u5F53\u524D Linux \u7528\u6237\u4E0D\u62E5\u6709\u5B89\u88C5\u76EE\u5F55\u6216 CLI\uFF0C\u6216\u6CA1\u6709\u5199\u5165\u6743\u9650\u3002\u8BF7\u8054\u7CFB\u539F\u5B89\u88C5\u8005\u66F4\u65B0\uFF1B\u6B64\u5904\u4E0D\u4F1A\u8FD0\u884C sudo \u6216\u66F4\u6362\u76EE\u5F55\u3002",
  cliVersionConnectionRequired: "\u8BF7\u5148\u786E\u8BA4\u6240\u9009 WSL \u8FDE\u63A5\uFF0C\u5B8C\u6210\u767B\u5F55/\u5207\u6362\u5E76\u4FDD\u5B58\u6216\u653E\u5F03\u8FDE\u63A5\u8349\u7A3F\u3002",
  cliVersionProbeFailed: "\u5B9E\u9645\u53EF\u6267\u884C\u6587\u4EF6\u7684\u7248\u672C\u63A2\u6D4B\u5931\u8D25\uFF1B\u4E0D\u4F1A\u5C06\u672A\u77E5\u7248\u672C\u6807\u8BB0\u4E3A\u6700\u65B0\u3002",
  cliVersionUnparseable: "codex --version \u672A\u8FD4\u56DE\u53D7\u652F\u6301\u7684\u4E25\u683C\u7A33\u5B9A\u7248\u672C\uFF1B\u9700\u8981\u624B\u52A8\u68C0\u67E5\u3002",
  cliVersionNoRestart: "\u5347\u7EA7\u4E0D\u4F1A\u91CD\u542F\u6216\u5207\u6362\u5DF2\u8FD0\u884C\u7684 App Server\uFF1B\u5B83\u4F1A\u7EE7\u7EED\u4F7F\u7528\u65E7\u7248\u672C\u3002\u8BF7\u7B49\u5F85 relay \u56DE\u5408\u3001\u4EA4\u4E92\u3001\u767B\u5F55\u548C\u5207\u6362\u7ED3\u675F\uFF0C\u5E76\u5173\u95ED\u5916\u90E8 Codex \u8FDB\u7A0B\uFF08\u6B64\u5904\u65E0\u6CD5\u68C0\u6D4B\uFF09\u3002\u672C\u6B21\u786E\u8BA4\u4E24\u5206\u949F\u5185\u6709\u6548\u3002",
  cliVersionInstallError: "\u672A\u80FD\u5B8C\u6210\u5B89\u88C5\u3002\u8BF7\u68C0\u67E5\u6240\u9009\u53D1\u884C\u7248\u7684\u7F51\u7EDC\u548C\u4EE3\u7406\u3001\u53EF\u7528\u78C1\u76D8\u7A7A\u95F4\uFF0C\u4EE5\u53CA\u5B89\u88C5\u76EE\u5F55\u7684\u5199\u5165\u6743\u9650\uFF0C\u518D\u68C0\u67E5\u78C1\u76D8\u4E0A\u7684\u7248\u672C\u3002\u4E0D\u4F1A\u81EA\u52A8\u91CD\u8BD5\u3002",
  cliVersionVerifyError: "\u5B89\u88C5\u540E\u672A\u80FD\u9A8C\u8BC1\u6240\u9009 CLI \u5DF2\u5207\u6362\u5230\u76EE\u6807\u7248\u672C\u3002\u8BF7\u91CD\u65B0\u68C0\u67E5\u53EF\u6267\u884C\u6587\u4EF6\u548C\u78C1\u76D8\u4E0A\u7684\u7248\u672C\uFF1B\u5728\u786E\u8BA4\u524D\uFF0C\u4E0D\u8981\u91CD\u65B0\u8FD0\u884C\u5347\u7EA7\u3002",
  cliVersionCleanupError: "\u672A\u80FD\u786E\u8BA4\u672C\u6B21\u5B89\u88C5\u8FDB\u7A0B\u5DF2\u505C\u6B62\u3002\u4E3A\u907F\u514D\u5E76\u53D1\u4FEE\u6539\uFF0Crelay \u64CD\u4F5C\u5C06\u4FDD\u6301\u963B\u6B62\u72B6\u6001\u3002\u8BF7\u624B\u52A8\u505C\u6B62\u672C\u6B21\u5B89\u88C5\u5668\u5E76\u68C0\u67E5\u5B9E\u9645\u5B89\u88C5\uFF0C\u7136\u540E\u91CD\u542F Harness\uFF1B\u4E0D\u8981\u518D\u6B21\u8FD0\u884C\u5347\u7EA7\u3002",
  cliVersionBusyError: "\u4ECD\u6709 relay \u64CD\u4F5C\u6B63\u5728\u8FDB\u884C\uFF0C\u6216\u6B63\u5728\u5347\u7EA7\u3002\u8BF7\u7B49\u5F85\u6240\u6709\u56DE\u5408\u3001\u4EA4\u4E92\u3001\u767B\u5F55\u548C\u5207\u6362\u7ED3\u675F\u540E\u91CD\u8BD5\u3002",
  cliVersionStaleError: "\u8FDE\u63A5\u3001\u8D26\u53F7\u3001\u53EF\u6267\u884C\u6587\u4EF6\u6216\u786E\u8BA4\u5DF2\u6539\u53D8/\u8FC7\u671F\u3002\u8BF7\u91CD\u65B0\u68C0\u67E5\u66F4\u65B0\u3002",
  cliVersionError: "\u65E0\u6CD5\u786E\u8BA4\u64CD\u4F5C\u7ED3\u679C\u3002\u8BF7\u5148\u8BFB\u53D6\u78C1\u76D8\u7248\u672C\u3002",
  cliVersionReadAgain: "\u91CD\u65B0\u8BFB\u53D6\u78C1\u76D8\u7248\u672C",
  cliVersionManifestError: "\u65E0\u6CD5\u9A8C\u8BC1\u5B98\u65B9\u53D1\u5E03\u6E05\u5355\u6216\u6240\u9009 Linux \u5E73\u53F0\u7684\u5B89\u88C5\u5305\u4FE1\u606F\u3002\u8BF7\u68C0\u67E5 releases.openai.com \u7684\u8FDE\u63A5\u3002",
  cliVersionDownloadError: "WSL \u672A\u80FD\u4E0B\u8F7D\u5B98\u65B9\u5B89\u88C5\u5305\u3002\u8BF7\u68C0\u67E5\u8BE5\u53D1\u884C\u7248\u7684\u7F51\u7EDC\u3001\u4EE3\u7406\u548C HTTPS \u8FDE\u63A5\u3002",
  cliVersionIntegrityError: "\u5B89\u88C5\u5305\u6821\u9A8C\u5931\u8D25\u3002\u8BF7\u91CD\u65B0\u68C0\u67E5\u5B98\u65B9\u7248\u672C\uFF0C\u4E0D\u8981\u4F7F\u7528\u672A\u7ECF\u9A8C\u8BC1\u7684\u6587\u4EF6\u3002",
  cliVersionPackageError: "\u5B98\u65B9\u5B89\u88C5\u5305\u7684\u7ED3\u6784\u6216\u5185\u5BB9\u4E0D\u53D7\u652F\u6301\u3002\u8BF7\u7531\u539F\u5B89\u88C5\u8005\u6838\u5BF9\u5B89\u88C5\u65B9\u5F0F\u3002",
  cliVersionConflictError: "\u76EE\u6807\u7248\u672C\u76EE\u5F55\u5DF2\u5B58\u5728\u6216\u6709\u5176\u4ED6\u5B89\u88C5\u5668\u6B63\u5728\u8FD0\u884C\u3002\u8BF7\u7B49\u5F85\u5176\u7ED3\u675F\uFF0C\u518D\u8BFB\u53D6\u78C1\u76D8\u7248\u672C\uFF1B\u4E0D\u8981\u624B\u52A8\u5220\u9664\u76EE\u5F55\u3002",
  cliVersionStorageError: "WSL \u5B89\u88C5\u76EE\u5F55\u65E0\u6CD5\u5199\u5165\u6216\u7A7A\u95F4\u4E0D\u8DB3\u3002\u8BF7\u6838\u5BF9\u76EE\u5F55\u6743\u9650\u548C\u78C1\u76D8\u7A7A\u95F4\u3002",
  cliVersionTimeoutError: "\u7B49\u5F85 CLI \u64CD\u4F5C\u8D85\u65F6\u3002\u8BF7\u5148\u6838\u5BF9\u78C1\u76D8\u7248\u672C\uFF0C\u4E0D\u8981\u91CD\u590D\u63D0\u4EA4\u5347\u7EA7\u3002",
  cliVersionInternalError: "Relay \u7EF4\u62A4\u670D\u52A1\u9047\u5230\u672A\u5206\u7C7B\u9519\u8BEF\u3002\u8BF7\u6838\u5BF9\u78C1\u76D8\u7248\u672C\uFF0C\u5E76\u4FDD\u7559\u9519\u8BEF\u7801\u7528\u4E8E\u6392\u67E5\u3002",
  cliVersionResponseError: "\u7EF4\u62A4\u670D\u52A1\u54CD\u5E94\u65E0\u6548\uFF0C\u65E0\u6CD5\u786E\u8BA4\u7ED3\u679C\u3002\u8BF7\u8BFB\u53D6\u78C1\u76D8\u7248\u672C\uFF0C\u4E0D\u8981\u91CD\u590D\u63D0\u4EA4\u5347\u7EA7\u3002",
  cliVersionTransportError: "\u4E0E DSH \u7EF4\u62A4\u670D\u52A1\u7684\u8FDE\u63A5\u4E2D\u65AD\u3002\u6062\u590D\u8FDE\u63A5\u540E\uFF0C\u8BF7\u5148\u8BFB\u53D6\u78C1\u76D8\u7248\u672C\uFF1B\u4E0D\u4F1A\u81EA\u52A8\u91CD\u8BD5\u5347\u7EA7\u3002",
  cliVersionRouteError: "\u5F53\u524D DSH \u672A\u63D0\u4F9B\u6B64\u7EF4\u62A4\u63A5\u53E3\u3002\u8BF7\u5728\u7A7A\u95F2\u65F6\u91CD\u542F DSH\uFF0C\u786E\u8BA4\u5DF2\u52A0\u8F7D\u65B0\u7248 Relay\u3002",
  cliVersionForbiddenError: "\u7EF4\u62A4\u8BF7\u6C42\u88AB\u62D2\u7EDD\u3002\u8BF7\u4F7F\u7528\u672C\u673A DSH \u5DF2\u6388\u6743\u7684\u64CD\u4F5C\u9875\u9762\u3002",
  cliVersionInputError: "\u7EF4\u62A4\u8BF7\u6C42\u683C\u5F0F\u4E0D\u5339\u914D\u3002\u8BF7\u5237\u65B0\u63D2\u4EF6\u9762\u677F\u5E76\u91CD\u65B0\u68C0\u67E5\u66F4\u65B0\u3002",
  cliVersionCancelledError: "\u7EF4\u62A4\u8BF7\u6C42\u5DF2\u53D6\u6D88\u3002\u8BF7\u5148\u786E\u8BA4\u78C1\u76D8\u7248\u672C\u3002",
  cliVersionUnavailableError: "\u5C1A\u672A\u786E\u8BA4\u5F53\u524D WSL \u4E2D\u7684 Codex \u53EF\u6267\u884C\u6587\u4EF6\u3002\u8BF7\u5728\u201C\u8FDE\u63A5\u201D\u4E2D\u68C0\u67E5\u53D1\u884C\u7248\u4E0E\u53EF\u6267\u884C\u6587\u4EF6\u8DEF\u5F84\u3002",
  studioResolveModelDraft: "\u6A21\u578B\u9875\u6709\u672A\u4FDD\u5B58\u4FEE\u6539\u3002\u8BF7\u5148\u4FDD\u5B58\u6216\u653E\u5F03\u6A21\u578B\u4FEE\u6539\uFF0C\u518D\u7F16\u8F91\u8FDE\u63A5\u8BBE\u7F6E\u3002",
  studioResolveConnectionDraft: "\u8FDE\u63A5\u9875\u6709\u672A\u4FDD\u5B58\u4FEE\u6539\u3002\u8BF7\u5148\u4FDD\u5B58\u6216\u653E\u5F03\u8FDE\u63A5\u4FEE\u6539\uFF0C\u518D\u7F16\u8F91\u6A21\u578B\u8BBE\u7F6E\u3002",
  studioAccount: "\u8D26\u6237",
  studioModels: "\u6A21\u578B",
  studioNetwork: "\u7F51\u7EDC",
  studioConnection: "\u8FDE\u63A5",
  studioAccountSummary: "\u767B\u5F55\u3001\u989D\u5EA6\u4E0E\u914D\u7F6E\u6587\u4EF6",
  studioSigningIn: "\u767B\u5F55\u5904\u7406\u4E2D",
  studioLoading: "\u6B63\u5728\u8BFB\u53D6",
  studioConnectionRequired: "\u8BF7\u5148\u5728\u300C\u8FDE\u63A5\u300D\u9875\u786E\u8BA4 WSL \u8FD0\u884C\u65F6\uFF1B\u8FD0\u884C\u65F6\u5C31\u7EEA\u540E\uFF0C\u6B64\u5904\u663E\u793A\u8D26\u53F7\u6216\u6A21\u578B\u8BBE\u7F6E\u3002",
  advancedNav: "\u9AD8\u7EA7",
  advancedDebug: "\u9AD8\u7EA7\u8C03\u8BD5\u6A21\u5F0F",
  advancedDebugDetail: "\u8F68\u8FF9\u4E0E\u8BCA\u65AD\u5305",
  statusTitle: "DSH-Codex Relay \u8FDE\u63A5",
  statusLoading: "\u6B63\u5728\u8BFB\u53D6",
  statusLoadingDetail: "\u6B63\u5728\u8BFB\u53D6 Codex App Server \u72B6\u6001\u3002",
  statusConnected: "\u5DF2\u8FDE\u63A5",
  statusNotStarted: "\u672A\u542F\u52A8",
  statusStarting: "\u6B63\u5728\u542F\u52A8",
  statusConnectionFailed: "\u8FDE\u63A5\u5931\u8D25",
  questionDeliveryUnknown: "\u56DE\u7B54\u9001\u8FBE\u672A\u786E\u8BA4\uFF0C\u8BF7\u6838\u5BF9\u540E\u518D\u53D1",
  questionExpired: "\u63D0\u95EE\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u5728\u5BF9\u8BDD\u4E2D\u56DE\u590D",
  questionUnavailable: "\u63D0\u95EE\u5361\u4E0D\u53EF\u7528\uFF0C\u8BF7\u5728\u5BF9\u8BDD\u4E2D\u56DE\u590D",
  statusUnavailable: "Codex \u4E0D\u53EF\u7528",
  statusRebindRequired: "\u9700\u8981\u91CD\u65B0\u7ED1\u5B9A",
  studioImport: "\u4F1A\u8BDD\u5BFC\u5165",
  studioImportSummary: "\u6309\u5DE5\u4F5C\u533A\u67E5\u627E Codex \u4F1A\u8BDD",
  importUnavailable: "\u5F53\u524D\u65E0\u6CD5\u8BFB\u53D6\u4F1A\u8BDD\u5BFC\u5165\u8BBE\u7F6E\u3002",
  importCatalogLoading: "\u6B63\u5728\u8BFB\u53D6\u5DE5\u4F5C\u533A\u5217\u8868\u2026",
  importCatalogError: "\u5DE5\u4F5C\u533A\u5217\u8868\u6682\u65F6\u4E0D\u53EF\u7528\u3002\u8BF7\u68C0\u67E5\u8FDE\u63A5\u540E\u91CD\u8BD5\u3002",
  importWaitRuntime: "\u8BF7\u5728\u8FDE\u63A5\u9875\u786E\u8BA4\u6240\u9009\u8FD0\u884C\u65F6\u5DF2\u751F\u6548\uFF0C\u5E76\u7B49\u5F85\u8FDB\u884C\u4E2D\u7684\u8BBE\u7F6E\u64CD\u4F5C\u5B8C\u6210\u3002",
  importPreviousBusy: "\u4E4B\u524D\u63D0\u4EA4\u7684\u5BFC\u5165\u4ECD\u5728\u8FDB\u884C\u3002\u5B8C\u6210\u524D\u4E0D\u80FD\u5F00\u59CB\u65B0\u7684\u5BFC\u5165\u3002",
  importRefreshFailed: "\u5BFC\u5165\u7ED3\u679C\u5DF2\u8FD4\u56DE\uFF0C\u4F46\u4F1A\u8BDD\u5217\u8868\u672A\u80FD\u5237\u65B0\u3002\u8BF7\u91CD\u65B0\u6253\u5F00\u4F1A\u8BDD\u5217\u8868\u67E5\u770B\u3002",
  importSelectionLimit: "\u6BCF\u6B21\u6700\u591A\u53EF\u5BFC\u5165 {limit} \u4E2A\u4F1A\u8BDD\uFF0C\u8BF7\u51CF\u5C11\u9009\u62E9\u540E\u7EE7\u7EED\u3002",
  importTitle: "\u5BFC\u5165 Codex \u4F1A\u8BDD",
  importDescription: "\u5C06\u6B64\u5DE5\u4F5C\u533A\u5DF2\u6709\u7684 Codex \u4F1A\u8BDD\u63A5\u5165 DSH\u3002",
  importWorkspaceLabel: "\u76EE\u6807 Workspace",
  importChooseWorkspace: "\u9009\u62E9\u8981\u626B\u63CF\u548C\u5BFC\u5165\u4F1A\u8BDD\u7684 Workspace\u3002",
  importScanAction: "\u626B\u63CF\u4F1A\u8BDD",
  importNoWorkspace: "\u8BF7\u5148\u6253\u5F00\u4E00\u4E2A\u5DE5\u4F5C\u533A\uFF0C\u518D\u5BFC\u5165 Codex \u4F1A\u8BDD\u3002",
  importScanning: "\u6B63\u5728\u67E5\u627E\u6B64\u5DE5\u4F5C\u533A\u7684 Codex \u4F1A\u8BDD...",
  importEmpty: "\u6B64\u5DE5\u4F5C\u533A\u6CA1\u6709\u53EF\u5BFC\u5165\u7684 Codex \u4F1A\u8BDD\u3002",
  importFound: "\u627E\u5230",
  importExisting: "\u5DF2\u5B58\u5728",
  importRecoverable: "\u5F85\u6062\u590D",
  importReady: "\u53EF\u5BFC\u5165",
  importCandidates: "\u53EF\u5BFC\u5165\u7684 Codex \u4F1A\u8BDD",
  importSelected: "\u5DF2\u9009\u62E9",
  importSelectAll: "\u5168\u9009",
  importClearSelection: "\u6E05\u7A7A",
  importStatusReady: "\u53EF\u5BFC\u5165",
  importStatusRecoverable: "\u5F85\u6062\u590D",
  importSelectedAction: "\u5BFC\u5165\u6240\u9009\u4F1A\u8BDD",
  importImporting: "\u6B63\u5728\u5BFC\u5165",
  importComplete: "\u6240\u9009\u4F1A\u8BDD\u5DF2\u5BFC\u5165\u6216\u5DF2\u5B58\u5728\u3002",
  importScanReady: "\u626B\u63CF\u5B8C\u6210\uFF1A\u6709 {count} \u4E2A\u4F1A\u8BDD\u53EF\u4F9B\u9009\u62E9\u3002",
  importRescanAction: "\u91CD\u65B0\u626B\u63CF",
  importPartial: "\u5BFC\u5165\u5DF2\u5B8C\u6210\uFF0C\u90E8\u5206\u4F1A\u8BDD\u9700\u8981\u91CD\u8BD5\u3002",
  importImported: "\u5DF2\u5BFC\u5165",
  importFailures: "\u5931\u8D25",
  importFailed: "\u5BFC\u5165\u5931\u8D25\u3002",
  close: "\u5173\u95ED",
  cancel: "\u53D6\u6D88",
  retry: "\u91CD\u8BD5",
  runtimeSettingsLoading: "\u6B63\u5728\u52A0\u8F7D Codex \u8BBE\u7F6E\u2026",
  runtimeSettingsUnavailable: "\u6B64\u90E8\u7F72\u672A\u63D0\u4F9B Codex \u8BBE\u7F6E\u8868\u5355\u3002",
  runtimeAwaitingApply: "\u5DF2\u4FDD\u5B58\u6216\u9009\u62E9\u8BBE\u7F6E\uFF0C\u6B63\u5728\u7B49\u5F85\u6240\u9009 Linux \u8FD0\u884C\u65F6\u786E\u8BA4\u3002\u5728\u6B64\u4E4B\u524D\uFF0CCLI \u8BBE\u7F6E\u548C\u767B\u5F55\u4E0D\u53EF\u7528\u3002",
  runtimeApplyFailed: "\u5C1A\u672A\u786E\u8BA4\u6240\u9009 Linux \u8FD0\u884C\u65F6\u3002\u8BF7\u91CD\u8BD5\uFF1B\u4FDD\u5B58\u7684\u8BBE\u7F6E\u4E0D\u4F1A\u88AB\u8BEF\u62A5\u4E3A\u5DF2\u751F\u6548\u3002",
  accountProfilesSelected: "\u5DF2\u9009\u62E9 \xB7 \u7B49\u5F85\u8FD0\u884C\u65F6",
  runtimeTitle: "DSH-Codex Relay",
  runtimeDescription: "\u5728 DSH \u684C\u9762\u7AEF\u6216 Web \u4E2D\u8FDE\u63A5 WSL \u5185\u7684\u539F\u751F Codex CLI\u3002",
  runtimeMode: "\u8FD0\u884C\u65F6\u6765\u6E90",
  runtimeAuto: "\u81EA\u52A8\u63A2\u6D4B",
  runtimeBundled: "\u968F\u63D2\u4EF6\u6253\u5305\u7684 @openai/codex",
  runtimePath: "\u81EA\u5B9A\u4E49\u53EF\u6267\u884C\u6587\u4EF6",
  runtimeWsl: "WSL\uFF08Linux \u539F\u751F Codex\uFF09",
  wslDistribution: "WSL \u53D1\u884C\u7248",
  wslDistributionAuto: "\u7559\u7A7A\u4EE5\u4FDD\u5B88\u63A2\u6D4B\u53D1\u884C\u7248\uFF1B\u65E0\u6CD5\u786E\u5B9A\u65F6\u9700\u660E\u786E\u6307\u5B9A\u3002",
  wslCodexExecutable: "Linux Codex \u53EF\u6267\u884C\u6587\u4EF6",
  wslCodexExecutableAuto: "\u7559\u7A7A\u4EE5\u5728\u6240\u9009\u53D1\u884C\u7248\u4E2D\u63A2\u6D4B\u539F\u751F Codex\u3002",
  wslCodexHome: "Linux CODEX_HOME",
  wslCodexHomeAuto: "\u7559\u7A7A\u4EE5\u4F7F\u7528 Linux \u7528\u6237\u7684\u9ED8\u8BA4 Codex \u4E3B\u76EE\u5F55\u3002",
  wslDefaultCwd: "Linux \u9ED8\u8BA4\u5DE5\u4F5C\u76EE\u5F55",
  wslDefaultCwdAuto: "\u7559\u7A7A\u4EE5\u4F7F\u7528 Linux \u7528\u6237\u7684\u4E3B\u76EE\u5F55\u3002",
  runtimeWslInvalid: "\u8DEF\u5F84\u5FC5\u987B\u7559\u7A7A\u6216\u4E3A Linux \u7EDD\u5BF9\u8DEF\u5F84\uFF08\u4EE5 / \u5F00\u5934\uFF0C\u65E0\u53CD\u659C\u6760\u6216\u63A7\u5236\u5B57\u7B26\uFF09\uFF1B\u53D1\u884C\u7248\u540D\u79F0\u4E0D\u80FD\u5305\u542B\u8DEF\u5F84\u6216\u9009\u9879\u3002",
  runtimeWslHint: "WSL \u4F7F\u7528\u72EC\u7ACB\u7684 Linux Codex \u72B6\u6001\u548C\u767B\u5F55\u4FE1\u606F\uFF0C\u4E0D\u4F1A\u56DE\u9000\u5230 Windows\u3002\u5207\u6362\u8FD0\u884C\u65F6\u57DF\u3001\u53D1\u884C\u7248\u6216 CODEX_HOME \u53EF\u80FD\u9700\u8981\u91CD\u542F DSH\u3002",
  runtimeModeHint: "\u81EA\u52A8\u63A2\u6D4B\u4F1A\u5148\u68C0\u67E5\u672C\u673A ChatGPT/Codex App\uFF0C\u5931\u8D25\u540E\u56DE\u9000\u5230\u63D2\u4EF6\u81EA\u5E26\u8FD0\u884C\u65F6\u3002",
  runtimePathLabel: "\u53EF\u6267\u884C\u6587\u4EF6\u8DEF\u5F84",
  runtimePathPlaceholder: "/Applications/ChatGPT.app/Contents/Resources/codex",
  runtimePathHint: "\u8BF7\u8F93\u5165\u771F\u5B9E\u53EF\u6267\u884C\u6587\u4EF6\u7684\u7EDD\u5BF9\u8DEF\u5F84\u3002",
  runtimePathRequired: "\u8BF7\u8F93\u5165\u53EF\u6267\u884C\u6587\u4EF6\u8DEF\u5F84\uFF0C\u6216\u9009\u62E9\u5176\u4ED6\u6765\u6E90\u3002",
  runtimeRestartHint: "\u539F\u751F\u8FD0\u884C\u65F6\u66F4\u65B0\u4F1A\u7B49\u5F85\u5F53\u524D\u5BF9\u8BDD\u5B8C\u6210\u5E76\u5237\u65B0\u6A21\u578B\u5217\u8868\u3002\u6D89\u53CA WSL \u72B6\u6001\u57DF\u7684\u53D8\u66F4\u53EF\u80FD\u9700\u8981\u91CD\u542F DSH\u3002",
  runtimeOverridden: "\u5DF2\u8986\u76D6",
  runtimeReset: "\u6062\u590D\u9ED8\u8BA4",
  runtimeReadOnly: "\u672C\u90E8\u7F72\u7684\u8BBE\u7F6E\u4E3A\u53EA\u8BFB\u3002",
  runtimeExpand: "\u5C55\u5F00\u8BBE\u7F6E",
  runtimeCollapse: "\u6536\u8D77\u8BBE\u7F6E",
  runtimeSave: "\u4FDD\u5B58",
  runtimeSaving: "\u4FDD\u5B58\u4E2D\u2026",
  runtimeDiscard: "\u653E\u5F03\u4FEE\u6539",
  runtimeUnsaved: "\u672A\u4FDD\u5B58",
  runtimeSaveFailed: "DSH \u672A\u786E\u8BA4\u4FDD\u5B58\u3002\u8BF7\u91CD\u65B0\u6253\u5F00\u8BBE\u7F6E\uFF0C\u6838\u5BF9\u5F53\u524D\u914D\u7F6E\u540E\u518D\u8BD5\u3002",
  relayFastOn: "Codex \u5FEB\u901F\u6863\u5DF2\u5F00\u542F\u3002\u70B9\u51FB\u5207\u6362\u5230\u6807\u51C6\u6863\uFF1B\u5FEB\u901F\u6863\u53EF\u80FD\u52A0\u5FEB\u989D\u5EA6\u6D88\u8017\u3002",
  relayFastOff: "Codex \u6807\u51C6\u6863\u3002\u70B9\u51FB\u5F00\u542F\u5FEB\u901F\u6863\uFF1B\u5FEB\u901F\u6863\u53EF\u80FD\u52A0\u5FEB\u989D\u5EA6\u6D88\u8017\u3002",
  relayFastBusy: "\u6B63\u5728\u5207\u6362 Codex \u901F\u5EA6\u6863\u2026",
  relayFastReadError: "\u6682\u65F6\u65E0\u6CD5\u8BFB\u53D6 Codex \u901F\u5EA6\u6216\u989D\u5EA6\u4FE1\u606F\u3002",
  relayFastWriteError: "\u65E0\u6CD5\u5207\u6362 Codex \u901F\u5EA6\u6863\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
  relayWeekly: "7 \u5929",
  relayFiveHour: "5 \u5C0F\u65F6",
  relayRemaining: "\u5269\u4F59 {percent}%",
  relayResets: "\u91CD\u7F6E\u65F6\u95F4\uFF1A{time}",
  relayContextUsed: "\u4E0A\u4E0B\u6587\u5DF2\u7528 {percent}%",
  relayContextDetail: "\u6700\u8FD1\u4E00\u6B21\u8F93\u5165 {used} / \u7A97\u53E3 {window} tokens\uFF08{percent}%\uFF09",
  relayContextAvailable: "\u5269\u4F59 {tokens} tokens",
  relayContextPanel: "\u4E0A\u4E0B\u6587\u4F7F\u7528\u60C5\u51B5",
  relayContextLastSample: "\u6700\u8FD1\u8F93\u5165\u91C7\u6837",
  relayContextLastSampleDetail: "\u4EC5\u4E3A Codex \u6700\u8FD1\u4E00\u6B21\u8BF7\u6C42\u7684\u8F93\u5165\u91C7\u6837\uFF0C\u5E76\u975E\u5F53\u524D\u4F1A\u8BDD\u7684\u5B9E\u65F6\u9884\u6D4B\u3002",
  relayContextEstimated: "\u538B\u7F29\u540E\u4F30\u7B97",
  relayContextEstimatedUsed: "\u4E0A\u4E0B\u6587\u538B\u7F29\u540E\u4F30\u7B97 ~{percent}%",
  relayContextEstimatedDetail: "\u538B\u7F29\u540E\u4F30\u7B97 {used} / \u7A97\u53E3 {window} tokens\uFF08~{percent}%\uFF09",
  relayContextEstimatedSampleDetail: "\u6765\u81EA Codex \u5DF2\u786E\u8BA4\u538B\u7F29\u540E\u7684\u4E0A\u4E0B\u6587\u91CD\u7B97\uFF1B\u4E0D\u662F\u8F93\u5165\u5B9E\u6D4B\uFF0C\u4E5F\u4E0D\u662F\u5F53\u524D\u4F1A\u8BDD\u7684\u5B9E\u65F6\u9884\u6D4B\u3002",
  relayContextUnmeasured: "0%\uFF08\u5F85\u6D4B\u91CF\uFF09",
  relayContextUnmeasuredDetail: "\u5C1A\u672A\u6536\u5230 Codex \u7684\u8F93\u5165\u7528\u91CF\uFF1B0% \u662F\u521D\u59CB\u5360\u4F4D\uFF0C\u7A97\u53E3\u5927\u5C0F\u4F1A\u5728\u9996\u6B21\u6A21\u578B\u8C03\u7528\u540E\u663E\u793A\u3002",
  relayContextChecking: "\u6B63\u5728\u8BFB\u53D6 Codex \u4E0A\u4E0B\u6587\uFF1B\u5F53\u524D\u8F93\u5165\u4E0E\u7A97\u53E3\u5927\u5C0F\u5C1A\u672A\u77E5\u3002",
  relayContextPending: "\u7B49\u5F85 Codex \u7528\u91CF\u91C7\u6837\uFF0C\u5F53\u524D\u8F93\u5165\u4E0E\u7A97\u53E3\u5927\u5C0F\u5C1A\u672A\u77E5\u3002",
  relayContextCompactionPending: "Codex \u6B63\u5728\u538B\u7F29\u4E0A\u4E0B\u6587\uFF0C\u7B49\u5F85\u65B0\u7684\u7528\u91CF\u8BFB\u6570\u3002",
  relayContextUnavailable: "\u5F53\u524D\u6A21\u578B\u6682\u65E0\u53EF\u9760\u7684\u4E0A\u4E0B\u6587\u91C7\u6837\uFF1B\u4E0D\u6CBF\u7528\u65E7\u6A21\u578B\u6216\u65E7\u4F1A\u8BDD\u7684\u6570\u5B57\u3002",
  relayContextUnknownWindow: "\u2014",
  nativeRateTitle: "CLI \u56DE\u5408\u541E\u5410\u7387",
  nativeRateCaption: "\u56DE\u5408\u541E\u5410 {rate} tok/s",
  nativeRateUnknown: "\u56DE\u5408\u541E\u5410\uFF1A\u672A\u77E5",
  nativeRatePending: "\u56DE\u5408\u541E\u5410\uFF1A\u8FDB\u884C\u4E2D",
  nativeRateModel: "CLI \u6A21\u578B",
  nativeRateOutput: "\u56DE\u5408\u8F93\u51FA Token\uFF08\u542B\u63A8\u7406\uFF09",
  nativeRateDuration: "CLI \u56DE\u5408\u603B\u8017\u65F6",
  nativeRateSeconds: "{seconds} \u79D2",
  nativeRatePurpose: "CLI \u672C\u56DE\u5408\u8F93\u51FA Token\uFF08\u542B\u63A8\u7406\uFF09\xF7 CLI \u539F\u751F\u56DE\u5408\u603B\u8017\u65F6\u3002\u5305\u542B\u7B49\u5F85\u3001\u5DE5\u5177\u6267\u884C\u548C\u91CD\u8BD5\uFF1B\u8868\u793A\u56DE\u5408\u6574\u4F53\u541E\u5410\uFF0C\u4E0D\u662F\u6A21\u578B\u7EAF\u751F\u6210\u901F\u5EA6\u3002",
  nativeRatePendingDetail: "CLI \u56DE\u5408\u4ECD\u5728\u8FDB\u884C\uFF0C\u5B8C\u6210\u540E\u8BFB\u53D6\u539F\u751F\u7528\u91CF\u548C\u8017\u65F6\u3002",
  nativeRateMissingBaseline: "\u6062\u590D\u4F1A\u8BDD\u65F6\u7F3A\u5C11\u56DE\u5408\u5F00\u59CB\u524D\u7684\u7D2F\u8BA1\u7528\u91CF\uFF0C\u65E0\u6CD5\u5B8C\u6574\u8BA1\u7B97\u672C\u56DE\u5408\u8F93\u51FA\uFF1B\u7B49\u5F85\u540E\u7EED\u5B8C\u6574\u56DE\u5408\u91C7\u6837\u3002",
  nativeRateMissingDuration: "CLI \u672A\u62A5\u544A\u6709\u6548\u7684\u56DE\u5408\u603B\u8017\u65F6\uFF0C\u5F53\u524D\u541E\u5410\u7387\u672A\u77E5\u3002",
  nativeRateUnavailable: "\u5C1A\u65E0\u5F52\u5C5E\u660E\u786E\u3001\u5B8C\u6574\u7ED3\u675F\u7684 CLI \u56DE\u5408\u91C7\u6837\u3002",
  statsRateCaption: "DSH \u7EDF\u8BA1\u901F\u7387\u5F85\u6D4B",
  statsRateStatisticalTitle: "DSH \u7EDF\u8BA1\u901F\u7387\uFF08\u53C2\u8003\uFF09",
  statsRateStatisticalValue: "{rate} tok/s",
  statsRateStatisticalCaption: "DSH {rate} tok/s\uFF08\u53C2\u8003\uFF09",
  statsRateStatisticalMissingFirst: "\u9996\u6BB5\u65F6\u95F4\u672A\u8BB0\u5F55",
  statsRateStatisticalPurpose: "\u6309 DSH \u5B98\u65B9\u53E3\u5F84\uFF1A\u672C\u6B65\u603B\u8F93\u51FA Token\uFF08\u542B\u63A8\u7406\uFF09/ \u9996\u4E2A\u6D41\u7247\u6BB5\u5230\u6700\u7EC8\u52A9\u624B\u5B8C\u6210\u7684\u63A5\u6536\u8017\u65F6\u3002\u4EC5\u4F5C\u5F53\u524D\u8FDE\u63A5/\u6A21\u578B/\u8F6E\u6B65\u7684\u7EDF\u8BA1\u53C2\u8003\uFF0C\u4E0D\u662F\u786C\u4EF6\u89E3\u7801\u5B9E\u6D4B\u3002",
  statsRateStatisticalSample: "{tokens} \u4E2A\u603B\u8F93\u51FA Token / {seconds} \u79D2\uFF08\u9996\u6BB5\u2192\u6700\u7EC8\u5B8C\u6210\uFF09",
  statsRateStatisticalLegacy: "\u65E7\u7248\u6295\u5F71\u5C1A\u65E0\u672C\u6B65\u9996\u6BB5\u63A5\u6536\u65F6\u95F4\uFF0C\u7B49\u5F85\u5F53\u524D\u8BF7\u6C42\u7684\u65B0\u7EDF\u8BA1\u91C7\u6837\uFF1B\u4E0D\u501F\u7528\u5386\u53F2\u5E73\u5747\u503C\u3002",
  statsRateReasonMissingFirst: "\u672A\u8BB0\u5F55\u672C\u6B65\u9996\u4E2A\u6D41\u7247\u6BB5\u7684\u63A5\u6536\u65F6\u95F4\uFF0C\u65E0\u6CD5\u6309 DSH \u7EDF\u8BA1\u53E3\u5F84\u8BA1\u7B97 TPS\uFF1B\u4E0D\u62FF\u6574\u6B65\u8017\u65F6\u6216\u5386\u53F2\u5E73\u5747\u4EE3\u66FF\u3002",
  statsRateReasonInvalidFirst: "\u9996\u6BB5\u63A5\u6536\u65F6\u95F4\u65E0\u6548\uFF0C\u6216\u4E0D\u65E9\u4E8E\u6700\u7EC8\u52A9\u624B\u5B8C\u6210\uFF1B\u672C\u6B65\u7EDF\u8BA1 TPS \u6682\u4E0D\u53EF\u7528\u3002",
  statsRateTitle: "\u5F53\u524D\u6A21\u578B \xB7 \u672C\u8F6E\u901F\u7387",
  statsRateScope: "\u4EC5\u9650\u5F53\u524D\u8FDE\u63A5 / \u6A21\u578B / \u672C\u8F6E / \u672C\u6B65\uFF0C\u4E0D\u501F\u7528\u5386\u53F2\u6837\u672C",
  statsRateConnection: "\u5F53\u524D\u8FDE\u63A5",
  statsRateRelay: "DSH-Codex Relay\uFF08relay-codex\uFF09",
  statsRateConnect: "Codex Connect\uFF08openai-codex\uFF09",
  statsRateModel: "\u5F53\u524D\u6A21\u578B",
  statsRateTurnStep: "\u672C\u8F6E / \u672C\u6B65",
  statsRateCoordinates: "\u7B2C {turn} \u8F6E / \u7B2C {step} \u6B65",
  statsRateDecode: "\u786C\u4EF6\u751F\u6210/\u89E3\u7801\u901F\u5EA6",
  statsRateUnknown: "\u672A\u77E5",
  statsRateDecodeUnknown: "\u786C\u4EF6\u89E3\u7801\u901F\u5EA6\u4ECD\u672A\u77E5\uFF1ADSH \u7684\u63A5\u6536\u65F6\u95F4\u7EDF\u8BA1\u4E0D\u7B49\u4E8E\u6A21\u578B\u7AEF\u72EC\u7ACB\u751F\u6210\u8BA1\u65F6\u3002\u7EDF\u8BA1 TPS \u53EF\u4F5C\u53C2\u8003\uFF0C\u4F46\u4E0D\u662F\u786C\u4EF6\u5B9E\u6D4B\u901F\u7387\u3002",
  statsRateHistoricalNotice: "\u539F\u4F1A\u8BDD\u7EDF\u8BA1\u4E2D\u7684\u6A21\u578B/\u5DE5\u5177\u7528\u65F6\u3001\u8F6E\u6B65\u3001TTFT\u3001\u8BA1\u8D39 Token \u548C\u7F13\u5B58\u547D\u4E2D\u53EF\u8DE8\u6A21\u578B\u7D2F\u8BA1\u3002TTFT \u662F\u9996\u4E2A\u53EF\u89C1\u6D41\u7247\u6BB5\u7684\u7B49\u5F85\u65F6\u95F4\uFF0C\u4E0D\u662F\u786C\u4EF6\u9996\u6B21\u751F\u6210 Token \u7684\u8BA1\u65F6\u3002",
  statsRateReference: "\u672C\u8F6E\u6574\u6B65\u975E\u63A8\u7406\u541E\u5410\u53C2\u8003",
  statsRateReferenceValue: "{rate} tok/s\uFF08\u53C2\u8003\uFF09",
  statsRateReferencePurpose: "\u975E\u63A8\u7406\u8F93\u51FA Token\uFF08\u63D0\u4F9B\u65B9\u8BA1\u8D39\u53E3\u5F84\uFF0C\u53EF\u80FD\u542B\u5DE5\u5177\u8C03\u7528\uFF09/ \u6574\u6B65\u8017\u65F6\uFF08\u542B\u7B49\u5F85\u3001\u601D\u8003\u548C\u539F\u751F\u5DE5\u5177\uFF09\uFF1B\u4E0D\u662F\u6A21\u578B\u751F\u6210\u901F\u5EA6\u3002",
  statsRateReferenceSample: "{tokens} \u4E2A\u975E\u63A8\u7406\u8F93\u51FA Token / {seconds} \u79D2",
  statsRateReferenceUnknown: "\u6837\u672C\u4E0D\u8DB3\u6216\u5F52\u5C5E\u5C1A\u672A\u786E\u8BA4\uFF0C\u4E0D\u501F\u7528\u65E7\u6A21\u578B\u3001\u65E7\u8F6E\u6B65\u6216\u65E7\u8FDE\u63A5\u7684\u6570\u5B57\u3002",
  statsRateCoverage: "\u672C\u8F6E\u91C7\u6837\u8986\u76D6",
  statsRateCoverageValue: "\u5339\u914D {matched} \u6B65 \xB7 \u6574\u6B65\u8BA1\u65F6 {timed} \u6B65 \xB7 \u5DF2\u77E5\u8F93\u51FA {known} \u6B65",
  statsRateReasonMissingRoute: "\u5F53\u524D\u8BF7\u6C42\u7684\u8FDE\u63A5/\u6A21\u578B\u5F52\u5C5E\u5C1A\u672A\u786E\u8BA4\uFF0C\u6682\u4E0D\u5C55\u793A\u6574\u6B65\u53C2\u8003\u3002",
  statsRateReasonUnsupportedRoute: "\u5F53\u524D\u8FDE\u63A5\u672A\u63D0\u4F9B\u6B64 Codex \u6574\u6B65\u53C2\u8003\u5408\u540C\u3002",
  statsRateReasonMissingSession: "\u91C7\u6837\u7F3A\u5C11\u5F53\u524D\u4F1A\u8BDD\u6807\u8BC6\uFF0C\u65E0\u6CD5\u786E\u8BA4\u5F52\u5C5E\u3002",
  statsRateReasonNoStep: "\u5F53\u524D\u6A21\u578B\u5C1A\u65E0\u53EF\u786E\u8BA4\u7684\u8F6E\u6B65\u91C7\u6837\uFF0C\u7B49\u5F85\u672C\u6B21\u8BF7\u6C42\u7684\u5B8C\u6574\u8D77\u6B62\u8FB9\u754C\u3002",
  statsRateReasonPending: "\u672C\u6B65\u4ECD\u5728\u8FDB\u884C\uFF1B\u5B8C\u6210\u7ED3\u7B97\u5E76\u6536\u5230\u672C\u6B65\u7528\u91CF\u540E\u624D\u80FD\u7ED9\u51FA\u53C2\u8003\u3002",
  statsRateReasonRouteMismatch: "\u91C7\u6837\u5C5E\u4E8E\u5176\u5B83\u8FDE\u63A5\u6216\u6A21\u578B\uFF1B\u5F53\u524D\u9009\u62E9\u4E0D\u4F1A\u501F\u7528\u5B83\u7684\u6570\u5B57\u3002",
  statsRateReasonSessionMismatch: "\u91C7\u6837\u4E0D\u5C5E\u4E8E\u5F53\u524D\u4F1A\u8BDD\uFF0C\u672A\u590D\u7528\u8BE5\u7528\u91CF\u6216\u8017\u65F6\u3002",
  statsRateReasonEpochMismatch: "\u91C7\u6837\u7684\u8BF7\u6C42\u4EE3\u6B21\u4E0E\u5F53\u524D\u4F5C\u7528\u57DF\u4E0D\u4E00\u81F4\uFF0C\u7B49\u5F85\u5F53\u524D\u8BF7\u6C42\u6295\u5F71\u3002",
  statsRateReasonSelectionChanged: "\u8FDE\u63A5\u3001\u6A21\u578B\u6216\u4F1A\u8BDD\u9009\u578B\u4EE3\u6B21\u5DF2\u53D8\u5316\uFF1B\u7B49\u5F85\u65B0\u8BF7\u6C42\u6837\u672C\uFF0C\u4E0D\u590D\u7528\u65E7\u8F6E\u6B65\u3002",
  statsRateReasonHistorical: "\u91C7\u6837\u6765\u81EA\u5386\u53F2\u6216\u5BFC\u5165\u524D\u7684\u7247\u6BB5\uFF0C\u4E0D\u7528\u4E8E\u5F53\u524D\u6A21\u578B\u672C\u8F6E\u53C2\u8003\u3002",
  statsRateReasonMissingBoundary: "\u672A\u914D\u5BF9\u5230\u672C\u6B65\u7684\u5B8C\u6574\u8D77\u6B62\u8FB9\u754C\uFF0C\u6682\u4E0D\u80FD\u8BA1\u7B97\u6574\u6B65\u53C2\u8003\u8017\u65F6\uFF1B\u4E0D\u4EE3\u8868\u8F93\u51FA Token \u4E3A\u96F6\u3002",
  statsRateReasonAmbiguousStep: "\u672C\u6B65\u8FB9\u754C\u6709\u6B67\u4E49\uFF0C\u65E0\u6CD5\u5B89\u5168\u5F52\u5C5E\u6574\u6B65\u6837\u672C\u3002",
  statsRateReasonRetryParallel: "\u68C0\u6D4B\u5230\u91CD\u8BD5\u6216\u5E76\u884C\u91C7\u6837\uFF0C\u672A\u5C06\u5B83\u4EEC\u5408\u6210\u5355\u4E2A\u672C\u6B65\u53C2\u8003\u3002",
  statsRateReasonInterrupted: "\u672C\u6B65\u672A\u6B63\u5E38\u5B8C\u6210\u7ED3\u7B97\uFF0C\u6682\u4E0D\u5C55\u793A\u5B8C\u6574\u8017\u65F6\u53C2\u8003\u3002",
  statsRateReasonMissingUsage: "\u672C\u6B65\u5C1A\u65E0\u5B8C\u6574\u8F93\u51FA\u7528\u91CF\uFF0C\u672A\u77E5\u4E0D\u5F53\u4F5C\u96F6\u901F\u7387\u3002",
  statsRateReasonInvalidUsage: "\u672C\u6B65\u7528\u91CF\u5B57\u6BB5\u672A\u901A\u8FC7\u4E00\u81F4\u6027\u68C0\u67E5\uFF0C\u672A\u636E\u6B64\u4F30\u7B97\u53C2\u8003\u3002",
  statsRateReasonMissingReasoning: "\u63D0\u4F9B\u65B9\u672A\u62A5\u544A\u672C\u6B65\u63A8\u7406 Token\uFF0C\u65E0\u6CD5\u53EF\u9760\u5206\u79BB\u975E\u63A8\u7406\u8F93\u51FA\uFF1B\u672A\u77E5\u4E0D\u5F53\u4F5C\u96F6\u3002",
  statsRateReasonMissingTiming: "\u672C\u6B65\u7F3A\u5C11\u6709\u6548\u7684\u5F00\u59CB\u6216\u7ED3\u7B97\u65F6\u95F4\uFF0C\u65E0\u6CD5\u8BA1\u7B97\u6574\u6B65\u53C2\u8003\u3002",
  statsRateReasonInvalidTiming: "\u672C\u6B65\u65F6\u95F4\u6233\u65E0\u6548\u6216\u8017\u65F6\u4E0D\u4E3A\u6B63\uFF0C\u672A\u636E\u6B64\u8BA1\u7B97\u53C2\u8003\u3002",
  statsRateReasonMissingProvenance: "\u672C\u6B65\u91C7\u6837\u7F3A\u5C11\u53EF\u4FE1\u5F52\u5C5E\u6216\u5FC5\u8981\u5B57\u6BB5\uFF0C\u7B49\u5F85\u5339\u914D\u7684\u5B8C\u6574\u6295\u5F71\u3002",
  statsRateReasonNoClock: "\u6B64\u91C7\u6837\u6CA1\u6709\u6240\u9700\u7684\u72EC\u7ACB\u8BA1\u65F6\u4F9D\u636E\uFF0C\u4E0D\u80FD\u4F5C\u4E3A\u53C2\u8003\uFF1B\u4E0D\u501F\u7528\u4F1A\u8BDD\u5E73\u5747\u503C\u3002",
  statsRateReasonNoOutput: "\u672C\u6B65\u5DF2\u62A5\u544A\u7684\u975E\u63A8\u7406\u8F93\u51FA Token \u4E3A\u96F6\uFF0C\u65E0\u6CD5\u7ED9\u51FA\u6B63\u7684\u541E\u5410\u53C2\u8003\u3002",
  wslConnectionTitle: "WSL \u8FDE\u63A5",
  wslDiscoveryNote: "\u8DEF\u5F84\u7559\u7A7A\u65F6\u5728\u6240\u9009\u53D1\u884C\u7248\u4E2D\u53D1\u73B0 Codex\uFF0C\u5E76\u4F7F\u7528 Linux \u7528\u6237\u73B0\u6709\u7684 Codex \u4E3B\u76EE\u5F55\u3002",
  wslAdvanced: "\u9AD8\u7EA7\u8DEF\u5F84",
  wslNotSelected: "WSL \u5C1A\u672A\u542F\u7528\u3002\u4FDD\u5B58\u6B64\u8FDE\u63A5\u5373\u53EF\u4F7F\u7528 Linux Codex\u3002",
  networkTitle: "\u7F51\u7EDC\u4EE3\u7406",
  networkDescription: "\u4EC5\u4F5C\u7528\u4E8E Linux Codex \u8FDB\u7A0B\uFF1B\u4E0D\u6539\u53D8\u8D26\u53F7\u914D\u7F6E\u6587\u4EF6\u3001\u5DF2\u6709\u7EBF\u7A0B\u6216\u5168\u5C40\u7F51\u7EDC\u3002\u4E0D\u4F7F\u7528\u663E\u5F0F\u4EE3\u7406\u4ECD\u53D7 TUN/VPN \u8DEF\u7531\u5F71\u54CD\u3002",
  networkMode: "\u8FDE\u63A5\u6A21\u5F0F",
  networkModeInherit: "\u7EE7\u627F Linux \u73AF\u5883",
  networkModeDirect: "\u4E0D\u4F7F\u7528\u663E\u5F0F\u4EE3\u7406",
  networkModeProxy: "\u4F7F\u7528\u4EE3\u7406",
  networkAddress: "\u81EA\u5B9A\u4E49\u4EE3\u7406\u5730\u5740",
  networkAddressHint: "\u4EC5\u63A5\u53D7 HTTP(S) \u6E90\u5730\u5740\uFF0C\u4E0D\u542B\u51ED\u636E\u3001\u8DEF\u5F84\u3001\u67E5\u8BE2\u53C2\u6570\u6216\u7247\u6BB5\u3002",
  networkApplied: "\u5F53\u524D\u5DF2\u5E94\u7528",
  networkSaved: "\u5DF2\u4FDD\u5B58\u7684\u8BBE\u7F6E",
  networkUnknown: "\u5C1A\u672A\u786E\u8BA4",
  networkAwaitingApply: "\u5DF2\u4FDD\u5B58\u7684\u7F51\u7EDC\u8BBE\u7F6E\u5C1A\u672A\u7531 Linux \u8FD0\u884C\u65F6\u786E\u8BA4\uFF1B\u5F53\u524D\u5DF2\u5E94\u7528\u503C\u4ECD\u4EE5\u4E0A\u65B9\u72B6\u6001\u4E3A\u51C6\u3002",
  networkRuntimePending: "\u5DF2\u4FDD\u5B58\uFF0C\u7B49\u5F85 Linux \u8FD0\u884C\u65F6\u5E94\u7528\uFF1B\u82E5\u6709\u8FDB\u884C\u4E2D\u7684\u5BF9\u8BDD\uFF0C\u5C06\u5728\u5176\u5B8C\u6210\u540E\u5207\u6362\u3002\u5C1A\u672A\u751F\u6548\u3002",
  networkDisabled: "\u8FDE\u63A5\u5E76\u786E\u8BA4 Linux \u8FD0\u884C\u65F6\u540E\u53EF\u64CD\u4F5C\uFF1B\u767B\u5F55\u8FDB\u884C\u4E2D\u3001\u8BBE\u7F6E\u4FDD\u5B58\u4E2D\u6216\u53EA\u8BFB\u65F6\u4E0D\u53EF\u66F4\u6539\u3002",
  networkTest: "\u6D4B\u8BD5\u6240\u9009\u8FDE\u63A5",
  networkTesting: "\u6B63\u5728\u6D4B\u8BD5\u2026",
  networkDetect: "\u68C0\u6D4B\u4EE3\u7406\u5730\u5740",
  networkDetecting: "\u6B63\u5728\u68C0\u6D4B\u2026",
  networkDetectionHint: "\u4EC5\u68C0\u6D4B\u5DF2\u4FDD\u5B58\u5730\u5740\u548C\u56FA\u5B9A\u672C\u673A\u56DE\u73AF\u5730\u5740\uFF08\u6700\u591A 5 \u4E2A\uFF09\uFF0C\u4E0D\u626B\u63CF\u5C40\u57DF\u7F51\u3002",
  networkResults: "\u8FDE\u63A5\u68C0\u6D4B\u7ED3\u679C",
  networkReachable: "\u7F51\u7EDC\u4F20\u8F93\u53EF\u8FBE\uFF1B\u4E0D\u4EE3\u8868\u8D26\u53F7\u6216\u6A21\u578B\u6388\u6743\u6210\u529F\u3002",
  networkUpstreamAuth: "\u7F51\u7EDC\u4F20\u8F93\u53EF\u8FBE\uFF0C\u4F46\u4E0A\u6E38\u8981\u6C42\u8BA4\u8BC1\u6216\u62D2\u7EDD\u8BBF\u95EE\uFF1B\u4E0D\u4EE3\u8868\u8D26\u53F7\u6216\u6A21\u578B\u6388\u6743\u6210\u529F\u3002",
  networkProxyAuth: "\u4EE3\u7406\u8981\u6C42\u8BA4\u8BC1\uFF0C\u65E0\u6CD5\u4F7F\u7528\u6B64\u5019\u9009\u3002",
  networkDnsFailure: "\u57DF\u540D\u89E3\u6790\u5931\u8D25\u3002",
  networkConnectionRefused: "\u8FDE\u63A5\u88AB\u62D2\u7EDD\u3002",
  networkTimeout: "\u8FDE\u63A5\u8D85\u65F6\u3002",
  networkTlsFailure: "\u5B89\u5168\u8FDE\u63A5\u6821\u9A8C\u5931\u8D25\u3002",
  networkConnectFailure: "\u8FDE\u63A5\u5931\u8D25\u3002",
  networkInvalid: "\u8BF7\u8F93\u5165\u6709\u6548\u7684 HTTP(S) \u6E90\u5730\u5740\uFF0C\u4E0D\u542B\u51ED\u636E\u3001\u8DEF\u5F84\u3001\u67E5\u8BE2\u53C2\u6570\u6216\u7247\u6BB5\u3002",
  networkHttpStatus: "HTTP {status}",
  networkUseProxy: "\u4F7F\u7528\u6B64\u4EE3\u7406",
  networkSelectedProxy: "\u5DF2\u9009\u62E9\u6B64\u4EE3\u7406",
  networkRestoreInheritance: "\u6062\u590D\u7EE7\u627F Linux \u73AF\u5883",
  networkTestRequired: "\u6FC0\u6D3B\u4EE3\u7406\u524D\u987B\u5728\u540C\u4E00 Linux \u8FD0\u884C\u65F6\u6D4B\u8BD5\u5B8C\u5168\u76F8\u540C\u7684\u5730\u5740\uFF1B\u4FEE\u6539\u5730\u5740\u3001\u5207\u6362\u8FD0\u884C\u65F6\u6216\u5173\u95ED\u9762\u677F\u540E\u987B\u91CD\u65B0\u6D4B\u8BD5\u3002",
  networkUnsaved: "\u7F51\u7EDC\u4FEE\u6539\u5C1A\u672A\u4FDD\u5B58\uFF1B\u4FDD\u5B58\u4E0D\u4F1A\u653E\u5F03\u5176\u5B83\u8BBE\u7F6E\u8349\u7A3F\u3002",
  networkRequestFailed: "\u65E0\u6CD5\u5B8C\u6210\u8FDE\u63A5\u68C0\u6D4B\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  networkInvalidResponse: "\u68C0\u6D4B\u8FD4\u56DE\u7684\u5730\u5740\u6216\u8FD0\u884C\u65F6\u4E0D\u5339\u914D\uFF0C\u7ED3\u679C\u672A\u88AB\u91C7\u7528\uFF0C\u8BF7\u91CD\u65B0\u68C0\u6D4B\u3002",
  networkSaveFailed: "\u7F51\u7EDC\u8BBE\u7F6E\u672A\u88AB\u63A5\u53D7\uFF1B\u5176\u5B83\u8BBE\u7F6E\u8349\u7A3F\u4FDD\u6301\u4E0D\u53D8\u3002",
  cliSettingsTitle: "Codex CLI \u9ED8\u8BA4\u8BBE\u7F6E",
  cliFetchModels: "\u83B7\u53D6\u6A21\u578B\u5217\u8868",
  cliFetchingModels: "\u6B63\u5728\u83B7\u53D6\u2026",
  cliFetchModelsHint: "\u83B7\u53D6\u5F53\u524D\u8D26\u53F7\u5728 Linux Codex \u4E2D\u652F\u6301\u7684\u6A21\u578B",
  cliModelFetchFailed: "\u6A21\u578B\u83B7\u53D6\u5931\u8D25\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  cliModelCatalogEmpty: "\u5F53\u524D\u8D26\u53F7\u8FD4\u56DE\u7684\u6A21\u578B\u76EE\u5F55\u4E3A\u7A7A\u3002",
  cliModelCatalogUpdated: "\u5DF2\u8BFB\u53D6 {count} \u4E2A\u53EF\u89C1\u6A21\u578B\u3002\u8BF7\u9009\u62E9\u6A21\u578B\u548C\u63A8\u7406\u6863\u4F4D\uFF0C\u518D\u4FDD\u5B58\u3002",
  cliModelCatalogFresh: "\u5DF2\u91CD\u65B0\u8BFB\u53D6 Codex \u6A21\u578B\u76EE\u5F55\uFF0C\u5171 {count} \u4E2A\u53EF\u89C1\u6A21\u578B\u3002\u9009\u62E9\u5E76\u4FDD\u5B58\u540E\u624D\u4F1A\u66F4\u6539\u9ED8\u8BA4\u6A21\u578B\u3002",
  cliModelCatalogCached: "\u672A\u786E\u8BA4\u5728\u7EBF\u66F4\u65B0\u3002\u5F53\u524D\u4E3A Codex \u8FD4\u56DE\u7684\u76EE\u5F55\uFF08{count} \u4E2A\u53EF\u89C1\u6A21\u578B\uFF09\uFF0C\u53EF\u80FD\u4ECD\u662F\u7F13\u5B58\uFF1B\u8BF7\u7A0D\u540E\u91CD\u65B0\u83B7\u53D6\u3002",
  cliContextTitle: "\u4E0A\u4E0B\u6587\u914D\u7F6E",
  cliContextWindow: "\u4E0A\u4E0B\u6587\u7A97\u53E3\uFF08tokens\uFF09",
  cliAutoCompactLimit: "\u81EA\u52A8\u538B\u7F29\u9608\u503C\uFF08tokens\uFF09",
  cliAutoCompactScope: "\u81EA\u52A8\u538B\u7F29\u8BA1\u6570\u8303\u56F4",
  cliAutoCompactTotal: "\u603B token \u6570",
  cliAutoCompactBodyAfterPrefix: "\u4E0D\u542B\u524D\u7F00\u7684\u6B63\u6587",
  cliContextInherited: "\u7EE7\u627F Codex \u9ED8\u8BA4\u503C",
  cliContextHint: "\u7559\u7A7A\u5373\u7EE7\u627F Codex \u539F\u751F\u9ED8\u8BA4\u503C\uFF1B\u53D8\u66F4\u4E3B\u8981\u4F5C\u7528\u4E8E\u65B0\u5EFA CLI \u7EBF\u7A0B\u3002",
  cliContextInvalid: "\u8BF7\u8F93\u5165\u6B63\u6574\u6570\uFF1B\u81EA\u52A8\u538B\u7F29\u9608\u503C\u5FC5\u987B\u5C0F\u4E8E\u8BBE\u5B9A\u7684\u4E0A\u4E0B\u6587\u7A97\u53E3\u3002",
  cliSettingsDetected: "\u5DF2\u8FDE\u63A5\uFF1A{distribution} \xB7 {version}",
  cliSettingsLoading: "\u6B63\u5728\u8BFB\u53D6 CLI \u8BBE\u7F6E\u2026",
  cliSettingsUnavailable: "\u8BF7\u5148\u8FDE\u63A5 WSL Codex\uFF0C\u518D\u8BFB\u53D6 CLI \u8BBE\u7F6E\u3002",
  cliSettingsFailed: "\u65E0\u6CD5\u8BFB\u53D6\u6216\u4FDD\u5B58 CLI \u8BBE\u7F6E\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
  cliSettingsModel: "\u6A21\u578B",
  cliSettingsEffort: "\u63A8\u7406\u7EA7\u522B",
  cliEffortUnsupported: "\u5F53\u524D\u63A8\u7406\u7EA7\u522B\u4E0D\u5339\u914D\u3002\u8BF7\u9009\u62E9\u5176\u4ED6\u7EA7\u522B\u6216\u201C\u4F7F\u7528 Codex \u9ED8\u8BA4\u503C\u201D\u3002",
  cliSettingsTier: "\u670D\u52A1\u901F\u5EA6\u6863",
  cliSettingsStandard: "\u6807\u51C6\u6863",
  cliSettingsDefault: "\u4F7F\u7528 Codex \u9ED8\u8BA4\u503C",
  cliSettingsSave: "\u4FDD\u5B58 CLI \u8BBE\u7F6E",
  cliSettingsOverrideHint: "\u5F53\u524D DSH \u4F1A\u8BDD\u7684\u6A21\u578B\u9009\u62E9\u548C\u5FEB\u901F\u6863\u4F1A\u8986\u76D6\u8FD9\u4E9B CLI \u9ED8\u8BA4\u8BBE\u7F6E\u3002",
  authTitle: "Linux Codex \u767B\u5F55",
  authMode: "\u8FDE\u63A5\u65B9\u5F0F",
  authSwitchBusy: "\u5F53\u524D\u4EFB\u52A1\u6216\u64CD\u4F5C\u5C1A\u672A\u7ED3\u675F\uFF0C\u6682\u65F6\u4E0D\u80FD\u5207\u6362\u3002\u8BF7\u7B49\u64CD\u4F5C\u5B8C\u6210\u540E\u91CD\u8BD5\u3002",
  authSwitching: "\u6B63\u5728\u68C0\u67E5\u5E76\u5207\u6362\u8D26\u6237\u2026",
  authSwitchNotSubmitted: "\u672A\u63D0\u4EA4\u8D26\u6237\u5207\u6362\u3002",
  authTarget: "\u5207\u56DE\u8BA2\u9605\uFF1A",
  authDefault: "\u9ED8\u8BA4\u8FDE\u63A5\uFF08\u5982\u539F\u8BA2\u9605\u4E3A\u547D\u540D\u914D\u7F6E\uFF0C\u8BF7\u5728\u4E0B\u65B9\u9009\u62E9\u4E00\u6B21\uFF09",
  authApiPrivate: "\u4EC5\u672C\u673A\u6D4F\u89C8\u5668\u6240\u6709\u8005\u53EF\u67E5\u770B\u3002\u8BF7\u786E\u8BA4\u5F53\u524D\u4E3A\u72EC\u7ACB API \u914D\u7F6E\uFF0C\u68C0\u67E5\u79C1\u6709\u76EE\u5F55\u548C\u539F\u751F\u6587\u4EF6\u6743\u9650\u540E\u5237\u65B0\u72B6\u6001\u3002",
  authModeSubscription: "ChatGPT \u8BA2\u9605",
  authModeApi: "OpenAI API",
  authModeHint: "\u5207\u6362\u4F1A\u4FDD\u7559\u4E24\u8FB9\u7684\u767B\u5F55\u548C\u5BC6\u94A5\u3002API \u5355\u72EC\u8BA1\u8D39\u3002\u8BF7\u5148\u7ED3\u675F\u6B63\u5728\u8FDB\u884C\u7684\u4EFB\u52A1\uFF0C\u5207\u6362\u540E\u65B0\u5EFA\u4F1A\u8BDD\u3002",
  authChooseApi: "\u6709\u591A\u4E2A API \u914D\u7F6E\u3002\u8BF7\u5728\u4E0B\u65B9\u9009\u62E9\u8981\u4F7F\u7528\u7684\u914D\u7F6E\uFF0C\u4E4B\u540E\u53EF\u5728\u9876\u90E8\u76F4\u63A5\u5207\u6362\u3002",
  authApiReveal: "\u663E\u793A\u5B8C\u6574\u5BC6\u94A5",
  authApiHide: "\u9690\u85CF\u5BC6\u94A5",
  authApiRevealHint: "\u53EF\u9009\u4E2D\u5B8C\u6574\u5BC6\u94A5\u300230 \u79D2\u5185\u81EA\u52A8\u9690\u85CF\uFF0C\u5931\u7126\u6216\u79BB\u5F00\u6B64\u9875\u4E5F\u4F1A\u6E05\u9664\u3002",
  authApiRevealError: "\u65E0\u6CD5\u5B89\u5168\u663E\u793A\u5BC6\u94A5\u3002\u8BF7\u68C0\u67E5\u72EC\u7ACB\u914D\u7F6E\u5E76\u5237\u65B0\u72B6\u6001\u3002",
  authApiSetup: "\u5982\u4F55\u5355\u72EC\u4F7F\u7528 OpenAI API Key\uFF1F",
  authApiCreate: "\u65E0\u9700\u9000\u51FA ChatGPT\u3002\u5728\u6240\u9009 WSL \u5185\u4F7F\u7528\u5B98\u65B9 Codex \u548C Python 3\uFF0C\u9996\u6B21\u8FD0\u884C\u4EE5\u4E0B\u547D\u4EE4\u65B0\u5EFA\u79C1\u6709\u76EE\u5F55\u3002\u82E5\u76EE\u5F55\u5DF2\u5B58\u5728\uFF0C\u8BF7\u5148\u6838\u5BF9\u7528\u9014\uFF0C\u4E0D\u8981\u8986\u76D6\u5DF2\u6709\u767B\u5F55\u3002",
  authApiSelect: "\u5728\u4E0B\u65B9\u6DFB\u52A0\u914D\u7F6E\u6587\u4EF6\uFF0C\u5C06\u547D\u4EE4\u8F93\u51FA\u7684\u7EDD\u5BF9\u8DEF\u5F84\u586B\u5165 CODEX_HOME\uFF0C\u4FDD\u5B58\u5E76\u9009\u62E9\u201C\u4F7F\u7528\u6B64\u914D\u7F6E\u6587\u4EF6\u201D\u3002\u7B49\u8FDE\u63A5\u5C31\u7EEA\u540E\u70B9\u201C\u4F7F\u7528 OpenAI API Key\u201D\u3002\u4EC5\u672C\u5730\u6240\u6709\u8005\u53EF\u5728\u7A7A\u95F2\u3001\u672A\u767B\u5F55\u3001\u65E0\u81EA\u5B9A\u4E49\u542F\u52A8\u53C2\u6570\u4E14\u914D\u7F6E\u5141\u8BB8\u65F6\u8F93\u5165\u3002\u5207\u56DE\u539F\u914D\u7F6E\u6216\u201C\u4F7F\u7528\u9ED8\u8BA4\u8FDE\u63A5\u201D\u5373\u53EF\u8FD4\u56DE\u3002",
  authApiLabel: "OpenAI API Key",
  authApiReady: "\u5DF2\u9009\u62E9\u72EC\u7ACB API \u914D\u7F6E\uFF0C\u5C1A\u672A\u8FDE\u63A5\u3002\u6B64\u914D\u7F6E\u6309\u91CF\u8BA1\u8D39\uFF0C\u4E0E ChatGPT \u8BA2\u9605\u5206\u5F00\uFF1B\u8FDE\u63A5\u540E\u4E0D\u663E\u793A\u8D26\u53F7\u5468\u989D\u5EA6\u6216 API \u5269\u4F59\u989D\u5EA6\u3002",
  authApiOpen: "\u4F7F\u7528 OpenAI API Key",
  authApiConnect: "\u4FDD\u5B58\u5230 Linux Codex \u5E76\u8FDE\u63A5",
  authApiBilling: "API \u6309\u91CF\u8BA1\u8D39\uFF0C\u4E0E ChatGPT \u8BA2\u9605\u5206\u5F00\uFF1B\u672C\u6A21\u5F0F\u4E0D\u663E\u793A API \u989D\u5EA6\u6216\u4F59\u989D\u3002\u5B98\u65B9 CLI \u5C06\u5BC6\u94A5\u660E\u6587\u4FDD\u5B58\u5728\u5F53\u524D\u72EC\u7ACB\u76EE\u5F55\u7684 auth.json \u4E2D\u3002\u4EC5\u4F7F\u7528\u53EF\u4FE1\u7684 WSL\u3001\u5B98\u65B9 CLI \u548C\u9879\u76EE\u3002",
  authApiDisconnect: "\u5220\u9664\u672C\u673A API \u5BC6\u94A5",
  authApiDisconnectHint: "\u8FD9\u4F1A\u5220\u9664\u5F53\u524D WSL \u914D\u7F6E\u4FDD\u5B58\u7684\u5BC6\u94A5\uFF0C\u65E0\u6CD5\u5728\u8FD9\u91CC\u6062\u590D\u3002\u53EA\u60F3\u5207\u6362\uFF1F\u8BF7\u70B9\u9876\u90E8\u201CChatGPT \u8BA2\u9605\u201D\u3002\u6B64\u64CD\u4F5C\u4E0D\u4F1A\u64A4\u9500 OpenAI \u5E73\u53F0\u4E0A\u7684\u5BC6\u94A5\u3002",
  authApiConfirm: "\u786E\u8BA4\u5220\u9664\u672C\u673A\u5BC6\u94A5",
  authApiInvalid: "\u683C\u5F0F\u4E0D\u6B63\u786E\u3002\u8BF7\u91CD\u65B0\u8F93\u5165\u4EE5 sk- \u5F00\u5934\u4E14\u4E0D\u542B\u7A7A\u683C\u7684\u5B8C\u6574\u5BC6\u94A5\u3002",
  authApiError: "\u672A\u80FD\u786E\u8BA4\u672C\u6B21\u66F4\u6539\u3002\u8BF7\u5148\u91CD\u65B0\u8BFB\u53D6\u72B6\u6001\uFF0C\u68C0\u67E5\u5F53\u524D\u914D\u7F6E\u548C\u767B\u5F55\u9650\u5236\uFF0C\u518D\u51B3\u5B9A\u662F\u5426\u91CD\u8BD5\u3002",
  authApiBusy: "Codex \u6B63\u5FD9\uFF0C\u7ED3\u675F\u540E\u8BF7\u91CD\u65B0\u8BFB\u53D6\u72B6\u6001\u3002",
  accountProfilesDefault: "\u4F7F\u7528\u9ED8\u8BA4\u8FDE\u63A5",
  authDescription: "\u901A\u8FC7\u6240\u9009 WSL \u4E2D\u7684\u5B98\u65B9 Codex App Server \u767B\u5F55\uFF1B\u51ED\u636E\u4EC5\u7531 Linux Codex \u4FDD\u5B58\u3002",
  authLoading: "\u6B63\u5728\u8BFB\u53D6 Codex \u767B\u5F55\u72B6\u6001\u2026",
  authSignedOut: "\u5F53\u524D\u5C1A\u672A\u4F7F\u7528 ChatGPT \u767B\u5F55\u3002",
  authDeviceCode: "\u8BBE\u5907\u7801\u767B\u5F55\uFF08\u63A8\u8350\uFF09",
  authBrowser: "\u6D4F\u89C8\u5668\u767B\u5F55",
  authStarting: "\u6B63\u5728\u542F\u52A8\u5B98\u65B9\u767B\u5F55\u2026",
  authPendingDevice: "\u6253\u5F00\u9A8C\u8BC1\u9875\u9762\uFF0C\u5728\u8BE5\u9875\u9762\u8F93\u5165\u4E0B\u9762\u7684\u8BBE\u5907\u4EE3\u7801\u3002",
  authPendingBrowser: "\u5728\u6D4F\u89C8\u5668\u5B8C\u6210\u5B98\u65B9 Codex \u767B\u5F55\u3002",
  authCode: "\u8BBE\u5907\u4EE3\u7801",
  authOpenVerification: "\u6253\u5F00\u9A8C\u8BC1\u9875\u9762",
  authOpenBrowser: "\u6253\u5F00\u767B\u5F55\u9875\u9762",
  authCancel: "\u53D6\u6D88\u767B\u5F55",
  authCanceling: "\u6B63\u5728\u53D6\u6D88\u2026",
  authSignedIn: "\u5DF2\u4F7F\u7528 ChatGPT \u767B\u5F55",
  authEmail: "\u8D26\u53F7",
  authPlan: "\u5957\u9910",
  authApiKeyActive: "Linux Codex \u5DF2\u914D\u7F6E API Key\uFF1AAPI \u6309\u91CF\u8BA1\u8D39\uFF0C\u4E0E ChatGPT \u8BA2\u9605\u5206\u5F00\uFF1B\u672C\u6A21\u5F0F\u4E0B\u4E0D\u663E\u793A\u8D26\u53F7\u5468\u989D\u5EA6\u6216 API \u5269\u4F59\u989D\u5EA6\u3002\u672C\u5730\u72B6\u6001\u4E0D\u4EE3\u8868\u5BC6\u94A5\u3001\u4F59\u989D\u6216\u6A21\u578B\u6743\u9650\u5DF2\u9A8C\u8BC1\u3002\u53EF\u5728\u4E0B\u65B9\u5207\u6362\u914D\u7F6E\u6587\u4EF6\u3002",
  authUnavailable: "\u8BF7\u5148\u8FDE\u63A5 WSL Codex\uFF0C\u518D\u8FDB\u884C\u767B\u5F55\u3002",
  authDenied: "\u6240\u9009 Codex \u914D\u7F6E\u7981\u6B62 ChatGPT \u767B\u5F55\u3002",
  authFailed: "\u767B\u5F55\u672A\u5B8C\u6210\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  authCanceled: "\u5DF2\u53D6\u6D88\u767B\u5F55\u3002",
  authReadError: "\u65E0\u6CD5\u8BFB\u53D6 Codex \u767B\u5F55\u72B6\u6001\uFF0C\u8BF7\u91CD\u8BD5\u3002",
  authSessionExpired: "DSH \u4F1A\u8BDD\u5DF2\u5931\u6548\uFF08401\uFF09\u3002\u8BF7\u91CD\u65B0\u8FDE\u63A5\u672C\u673A DSH \u540E\u518D\u8BD5\u3002",
  authOwnerRequired: "DSH \u62D2\u7EDD\u4E86\u8D26\u6237\u8BF7\u6C42\uFF08403\uFF09\u3002\u8BF7\u5728\u672C\u673A\u684C\u9762\u7AEF\u6216\u5DF2\u767B\u5F55\u7684\u672C\u673A\u6240\u6709\u8005\u9875\u9762\u64CD\u4F5C\u3002",
  authServiceError: "\u65E0\u6CD5\u8FDE\u63A5 DSH \u7684 Relay \u8D26\u6237\u670D\u52A1\u3002\u8BF7\u786E\u8BA4\u63D2\u4EF6\u5DF2\u542F\u7528\u5E76\u91CD\u65B0\u8FDE\u63A5 DSH\u3002",
  authStatusInvalid: "Relay \u8FD4\u56DE\u7684\u8D26\u6237\u72B6\u6001\u683C\u5F0F\u4E0D\u6B63\u786E\u3002\u8BF7\u786E\u8BA4\u5BA2\u6237\u7AEF\u4E0E\u4E3B\u673A\u7684\u63D2\u4EF6\u7248\u672C\u4E00\u81F4\u3002",
  authReadTimeout: "\u8BFB\u53D6\u8D26\u6237\u72B6\u6001\u8D85\u65F6\u3002\u8BF7\u7A0D\u540E\u91CD\u65B0\u8BFB\u53D6\uFF0C\u65E0\u9700\u91CD\u65B0\u767B\u5F55\u3002",
  authNativeError: "Relay \u5DF2\u8FDE\u63A5\uFF0C\u4F46 Linux Codex \u672A\u80FD\u8FD4\u56DE\u8D26\u6237\u4FE1\u606F\u3002\u8BF7\u68C0\u67E5\u201C\u8FDE\u63A5\u201D\u4E2D\u7684\u8FD0\u884C\u65F6\uFF0C\u518D\u91CD\u65B0\u8BFB\u53D6\u72B6\u6001\u3002",
  authStartError: "\u65E0\u6CD5\u542F\u52A8 Codex \u767B\u5F55\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
  authCancelError: "\u53D6\u6D88\u767B\u5F55\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
  authUnsafeUrl: "Codex \u8FD4\u56DE\u7684\u767B\u5F55\u5730\u5740\u4E0D\u5B89\u5168\uFF0C\u5DF2\u62D2\u7EDD\u6253\u5F00\u3002",
  authRetry: "\u91CD\u65B0\u8BFB\u53D6\u72B6\u6001",
  authReadSuccess: "\u2713 \u672C\u5730\u72B6\u6001\u8BFB\u53D6\u6210\u529F\u3002\u4EC5\u68C0\u67E5 Linux Codex \u767B\u5F55\u72B6\u6001\uFF0C\u672A\u8054\u7F51\u9A8C\u8BC1\u3002",
  authReadFailed: "\u6240\u9009\u7684 Linux Codex \u8FD0\u884C\u65F6\u5C1A\u672A\u5C31\u7EEA\u3002\u8BF7\u68C0\u67E5\u201C\u8FDE\u63A5\u201D\u540E\u91CD\u8BD5\u3002",
  cliApiLocal: "\u5F53\u524D\u4E3A\u672C\u5730 CLI \u76EE\u5F55\uFF0C\u5C1A\u672A\u6838\u5BF9 API \u6743\u9650\u3002\u70B9\u51FB\u201C\u83B7\u53D6\u6A21\u578B\u5217\u8868\u201D\u5C06\u4F7F\u7528\u6B64\u914D\u7F6E\u7684\u5BC6\u94A5\u8BBF\u95EE OpenAI \u5B98\u65B9\u6A21\u578B\u76EE\u5F55\u3002",
  cliApiOnline: "\u2713 OpenAI \u5728\u7EBF\u76EE\u5F55\u5171 {total} \u4E2A\u6A21\u578B\uFF0C\u4E0E CLI \u53EF\u89C1\u7684 {native} \u4E2A\u6A21\u578B\u7CBE\u786E\u5339\u914D {count} \u4E2A\u3002\u4EC5\u5217\u51FA\u5339\u914D\u9879\uFF1B\u6863\u4F4D\u6765\u81EA CLI\uFF0C\u672A\u6D4B\u8BD5\u5B9E\u9645\u8C03\u7528\u6216\u4F59\u989D\u3002",
  cliApiNoMatch: "\u6CA1\u6709\u5339\u914D\u9879\u3002\u8BF7\u68C0\u67E5 API \u9879\u76EE\u6743\u9650\u548C CLI \u7248\u672C\uFF0C\u4E0D\u4F1A\u81EA\u52A8\u5207\u6362\u6A21\u578B\u3002",
  cliApiNetwork: "\u5728\u7EBF\u83B7\u53D6\u5931\u8D25\u3002\u8BF7\u68C0\u67E5 WSL \u7F51\u7EDC\u4E0E\u8BC1\u4E66\uFF1B\u6307\u5B9A\u4EE3\u7406\u4EC5\u652F\u6301\u65E0\u51ED\u636E HTTP CONNECT\u3002",
  cliApiDenied: "OpenAI \u62D2\u7EDD\u8BBF\u95EE\u6A21\u578B\u76EE\u5F55\u3002\u8BF7\u68C0\u67E5\u5BC6\u94A5\u548C\u9879\u76EE\u7684\u6A21\u578B\u8BFB\u53D6\u6743\u9650\u3002",
  cliApiLimit: "OpenAI \u9650\u5236\u4E86\u8BF7\u6C42\u9891\u7387\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
  cliApiProfile: "\u8BF7\u786E\u8BA4\u5DF2\u5728\u53D7\u4FE1\u7684\u72EC\u7ACB API \u914D\u7F6E\u4E2D\u767B\u5F55\uFF0C\u76EE\u5F55\u548C\u5BC6\u94A5\u6587\u4EF6\u7684\u6743\u9650\u6B63\u786E\u3002",
  cliApiFailed: "\u5728\u7EBF\u83B7\u53D6\u5931\u8D25\u3002\u539F\u76EE\u5F55\u672A\u66F4\u65B0\uFF0C\u4E0D\u80FD\u636E\u6B64\u786E\u8BA4\u5F53\u524D\u6A21\u578B\u6743\u9650\u3002",
  cliApiEffortInvalid: "\u6B64 API \u6A21\u578B\u4E0D\u652F\u6301\u539F\u6765\u7684\u63A8\u7406\u6863\u4F4D\u3002\u8BF7\u9009\u62E9\u53EF\u7528\u6863\u4F4D\u6216\u6062\u590D Codex \u9ED8\u8BA4\u8BBE\u7F6E\u3002",
  authAccountSummary: "\u5F53\u524D\u8D26\u53F7",
  authAccountActive: "\u5F53\u524D\u4F7F\u7528",
  authRefresh: "\u5237\u65B0\u8D26\u53F7\u548C\u989D\u5EA6",
  authRefreshing: "\u6B63\u5728\u5237\u65B0\u8D26\u53F7\u548C\u989D\u5EA6\u2026",
  authRefreshError: "\u65E0\u6CD5\u5237\u65B0\u8D26\u53F7\u548C\u989D\u5EA6\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
  authQuotaRefreshed: "\u8D26\u53F7\u548C\u989D\u5EA6\u72B6\u6001\u5DF2\u5237\u65B0\u3002",
  authSignOut: "\u9000\u51FA\u767B\u5F55",
  authSignOutConfirm: "\u8981\u9000\u51FA\u5F53\u524D Linux Codex \u8D26\u53F7\u5417\uFF1F",
  authSignOutDetail: "\u8FD9\u5C06\u79FB\u9664\u5F53\u524D Linux Codex \u8FD0\u884C\u65F6\u4E2D\u7684\u8D26\u53F7\u3002",
  authConfirmSignOut: "\u786E\u8BA4\u9000\u51FA\u767B\u5F55",
  authSigningOut: "\u6B63\u5728\u9000\u51FA\u767B\u5F55\u2026",
  authLogoutError: "\u65E0\u6CD5\u9000\u51FA\u767B\u5F55\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002",
  authNativeSessionsUnavailable: "\u6B64 Codex \u7248\u672C\u4E0D\u63D0\u4F9B\u539F\u751F\u591A\u8D26\u53F7\u4F1A\u8BDD\u7BA1\u7406\u3002",
  accountProfilesTitle: "Linux \u8D26\u53F7\u914D\u7F6E\u6587\u4EF6",
  accountProfilesDescription: "\u6BCF\u4E2A\u914D\u7F6E\u6587\u4EF6\u4EC5\u4FDD\u5B58 WSL \u8FDE\u63A5\u548C\u9694\u79BB\u7684 CODEX_HOME \u8DEF\u5F84\uFF1B\u4E0D\u4FDD\u5B58\u51ED\u636E\u3002",
  accountProfilesCurrentTitle: "\u5F53\u524D\u72B6\u6001\u57DF",
  accountProfilesCurrentDescription: "\u9ED8\u8BA4\u8FDE\u63A5\u4F7F\u7528\u73B0\u6709 WSL \u8BBE\u7F6E\u3002\u5DF2\u5B8C\u6210\u7684\u7EBF\u7A0B\u4ECD\u5C5E\u4E8E\u5176\u539F\u59CB\u72B6\u6001\u57DF\u3002",
  accountProfilesSavedTitle: "\u5DF2\u4FDD\u5B58\u7684\u914D\u7F6E\u6587\u4EF6",
  accountProfilesEmpty: "\u5C1A\u672A\u4FDD\u5B58\u9694\u79BB\u8D26\u53F7\u914D\u7F6E\u6587\u4EF6\u3002",
  accountProfilesActive: "\u5F53\u524D\u4F7F\u7528",
  accountProfilesUse: "\u4F7F\u7528\u6B64\u914D\u7F6E\u6587\u4EF6",
  accountProfilesEdit: "\u7F16\u8F91",
  accountProfilesRemove: "\u79FB\u9664",
  accountProfilesAdd: "\u6DFB\u52A0\u914D\u7F6E\u6587\u4EF6",
  accountProfilesEditTitle: "\u7F16\u8F91 Linux \u8D26\u53F7\u914D\u7F6E\u6587\u4EF6",
  accountProfilesAddTitle: "\u6DFB\u52A0 Linux \u8D26\u53F7\u914D\u7F6E\u6587\u4EF6",
  accountProfilesName: "\u672C\u5730\u540D\u79F0",
  accountProfilesDistribution: "WSL \u53D1\u884C\u7248",
  accountProfilesExecutable: "Linux Codex \u53EF\u6267\u884C\u6587\u4EF6\uFF08\u53EF\u9009\uFF09",
  accountProfilesHome: "\u9694\u79BB Linux CODEX_HOME",
  accountProfilesDefaultCwd: "\u9ED8\u8BA4 Linux \u5DE5\u4F5C\u76EE\u5F55\uFF08\u53EF\u9009\uFF09",
  accountProfilesSave: "\u4FDD\u5B58\u914D\u7F6E\u6587\u4EF6",
  accountProfilesSaveBlocked: "\u6682\u65F6\u65E0\u6CD5\u4FDD\u5B58\u914D\u7F6E\u6587\u4EF6\u3002\u8BF7\u5148\u5904\u7406\u6B63\u5728\u8FDB\u884C\u7684\u64CD\u4F5C\u6216\u5176\u4ED6\u672A\u4FDD\u5B58\u4FEE\u6539\u540E\u91CD\u8BD5\u3002",
  accountProfilesSaveInvalid: "\u914D\u7F6E\u6587\u4EF6\u65E0\u6548\uFF0C\u8BF7\u68C0\u67E5\u540D\u79F0\u3001\u53D1\u884C\u7248\u548C Linux \u8DEF\u5F84\u540E\u91CD\u8BD5\u3002",
  accountProfilesSaveLimit: "\u6700\u591A\u4FDD\u5B58 12 \u4E2A\u914D\u7F6E\u6587\u4EF6\u3002\u8BF7\u5148\u79FB\u9664\u4E0D\u518D\u4F7F\u7528\u7684\u914D\u7F6E\u6587\u4EF6\u3002",
  accountProfilesDuplicateName: "\u6B64\u540D\u79F0\u5DF2\u88AB\u5176\u4ED6\u914D\u7F6E\u6587\u4EF6\u4F7F\u7528\uFF0C\u8BF7\u66F4\u6362\u540D\u79F0\u3002",
  accountProfilesDuplicateLocation: "\u6B64\u53D1\u884C\u7248\u7684 CODEX_HOME \u5DF2\u88AB\u5176\u4ED6\u914D\u7F6E\u6587\u4EF6\u4F7F\u7528\uFF0C\u8BF7\u9009\u62E9\u9694\u79BB\u76EE\u5F55\u3002",
  accountProfilesSaveFailed: "\u914D\u7F6E\u6587\u4EF6\u672A\u88AB\u4FDD\u5B58\uFF0C\u8BF7\u91CD\u8BD5\u3002\u8349\u7A3F\u5DF2\u4FDD\u7559\u3002",
  accountProfilesSaveDisposed: "\u6B64\u8BBE\u7F6E\u9762\u677F\u5DF2\u505C\u6B62\u4FDD\u5B58\u3002\u8BF7\u91CD\u65B0\u6253\u5F00\u9762\u677F\u540E\u91CD\u8BD5\u3002",
  accountProfilesCancel: "\u53D6\u6D88",
  accountProfilesRemoveConfirm: "\u79FB\u9664\u6B64\u914D\u7F6E\u6587\u4EF6\u5417\uFF1F",
  accountProfilesRemoveDetail: "\u8FD9\u4E0D\u4F1A\u5220\u9664 Linux \u76EE\u5F55\u3001Codex \u767B\u5F55\u3001\u51ED\u636E\u6216\u7EBF\u7A0B\u3002",
  accountProfilesConfirmRemove: "\u786E\u8BA4\u79FB\u9664",
  accountProfilesReadOnly: "\u5F53\u524D\u8BBE\u7F6E\u53EA\u8BFB\uFF0C\u65E0\u6CD5\u7BA1\u7406\u8D26\u53F7\u914D\u7F6E\u6587\u4EF6\u3002",
  accountProfilesGuidance: "CODEX_HOME \u5FC5\u987B\u5DF2\u7ECF\u662F\u5B58\u5728\u7684\u9694\u79BB Linux \u76EE\u5F55\uFF1B\u8BA4\u8BC1\u7531 Codex \u7BA1\u7406\u3002",
  accountProfilesInvalidName: "\u540D\u79F0\u5FC5\u987B\u4E3A 1\u201364 \u4E2A\u975E\u63A7\u5236\u5B57\u7B26\uFF0C\u4E14\u4E0D\u80FD\u4E0E\u5176\u4ED6\u540D\u79F0\u91CD\u590D\u3002",
  accountProfilesInvalidDistribution: "\u8BF7\u9009\u62E9\u6709\u6548\u4E14\u975E\u7A7A\u7684 WSL \u53D1\u884C\u7248\u540D\u79F0\u3002",
  accountProfilesInvalidHome: "\u8BF7\u8F93\u5165\u5DF2\u5B58\u5728\u7684\u7EDD\u5BF9 Linux CODEX_HOME\uFF0C\u4E14\u4E0D\u5F97\u4E0E\u53E6\u4E00\u914D\u7F6E\u6587\u4EF6\u590D\u7528\u3002",
  accountProfilesInvalidExecutable: "Codex \u53EF\u6267\u884C\u6587\u4EF6\u7559\u7A7A\u6216\u586B\u5199\u7EDD\u5BF9 Linux \u8DEF\u5F84\u3002",
  accountProfilesInvalidDefaultCwd: "\u9ED8\u8BA4\u5DE5\u4F5C\u76EE\u5F55\u7559\u7A7A\u6216\u586B\u5199\u7EDD\u5BF9 Linux \u8DEF\u5F84\u3002",
  accountProfilesSwitchWarning: "\u5207\u6362\u5C06\u91CD\u542F Linux Codex\uFF0C\u5E76\u66F4\u6539\u6574\u4E2A Relay \u4F7F\u7528\u7684\u8D26\u53F7\u4E0E\u8BA1\u8D39\u65B9\u5F0F\u3002API \u7528\u91CF\u5355\u72EC\u8BA1\u8D39\uFF0C\u5DF2\u6709\u7EBF\u7A0B\u4ECD\u5C5E\u4E8E\u539F\u914D\u7F6E\u3002",
  accountProfilesLoginPending: "\u5B98\u65B9 Codex \u767B\u5F55\u4ECD\u5728\u8FDB\u884C\uFF1B\u53D6\u6D88\u6216\u5B8C\u6210\u767B\u5F55\u540E\u624D\u80FD\u5207\u6362\u914D\u7F6E\u6587\u4EF6\u3002"
};
var en2 = {
  workbenchLanguage: "en",
  cliVersionTitle: "Codex CLI version and updates",
  cliVersionInstalled: "Installed CLI version (on disk)",
  cliVersionDistribution: "WSL distribution",
  cliVersionExecutable: "Resolved executable",
  cliVersionLatest: "Official latest stable",
  cliVersionMethod: "Detected installation method",
  cliVersionStandalone: "Standalone",
  cliVersionNpm: "Global npm package",
  cliVersionStandaloneRoot: "Standalone installation directory",
  cliVersionPrefix: "This user\u2019s npm prefix",
  cliVersionUnknown: "Unknown",
  cliVersionCheck: "Check updates",
  cliVersionChecking: "Checking the actual CLI\u2026",
  cliVersionInProgress: "Updating CLI\u2026",
  cliVersionUpgrade: "Upgrade\u2026",
  cliVersionNotNow: "Not now",
  cliVersionConfirmTitle: "Confirm selected Codex CLI upgrade",
  cliVersionConfirm: "Upgrade the CLI in {distribution} from {current} to the pinned version {target}, using the existing npm prefix {prefix}. This modifies the installation containing this executable.",
  cliVersionConfirmStandalone: "Upgrade this standalone CLI in {distribution} from {current} to {target} as the current Linux user. The new version is installed under {prefix}. After installation, the existing CLI entry switches to that version automatically; no PATH change is needed.",
  cliVersionConfirmUpgrade: "Confirm upgrade to {target}",
  cliVersionUpgrading: "Upgrading; do not start new Codex operations. Closing this panel does not undo a submitted background upgrade. Check the installed version if interrupted.",
  cliVersionUpgradingStandalone: "Downloading and installing the standalone release. This may take several minutes. Leave the panel open and do not start new Codex operations. Closing the panel does not undo a submitted background upgrade. Check the installed version if interrupted.",
  cliVersionUpgraded: "The installed CLI was re-probed and verified at the target version. Existing App Servers are unchanged; only new processes use it. Reload the connection or restart Harness when idle to apply it to the runtime.",
  cliVersionCurrent: "The installed CLI matches the latest stable version from this check.",
  cliVersionNewer: "The installed CLI is newer than the official stable release; no downgrade is offered.",
  cliVersionUpdateAvailable: "A stable update is available. Nothing is installed until you confirm the target version.",
  cliVersionManualUpdate: "A stable update is available, but this installation cannot be upgraded here.",
  cliVersionUnchecked: "Latest official version not checked. Opening this panel never installs or upgrades the CLI.",
  cliVersionCannotCompare: "The official version was checked, but the actual CLI version is unknown; it cannot be called up to date.",
  cliVersionRegistryFailed: "The stable version or the release details for this platform could not be verified. Nothing was installed. Check your connection and try again.",
  cliVersionRegistryNotice: "Check updates looks up the official @openai/codex stable version at registry.npmjs.org. Before offering a standalone upgrade, it also checks the platform release details and expected checksum at releases.openai.com. It does not download the CLI package or install anything.",
  cliVersionManual: "The selected CLI could not be verified for upgrade. Update it manually in this distribution using its original installation method; do not install another CLI elsewhere.",
  cliVersionManualRoot: "The Linux user is root or has a sudo user mismatch. Ask the original installing user to update manually; this feature never runs sudo or changes user.",
  cliVersionManualPermissions: "The installation directory or CLI is not owned or writable by the current Linux user. Ask the original installer to update it; this feature never uses sudo or another directory.",
  cliVersionConnectionRequired: "Confirm the selected WSL connection, finish login/switching, and save or discard connection drafts first.",
  cliVersionProbeFailed: "The actual executable could not be probed; an unknown version is never labeled current.",
  cliVersionUnparseable: "codex --version did not return a supported strict stable version. Check the installation manually.",
  cliVersionNoRestart: "An already-running App Server stays on its old version; it is not restarted or switched. Wait for relay turns, interactions, logins and switches to finish, and close external Codex processes (they cannot be detected here). Confirmation expires after two minutes.",
  cliVersionInstallError: "Installation did not complete. Check the selected distribution\u2019s network and proxy, available disk space and write access to the installation directory, then check the version on disk. No automatic retry is attempted.",
  cliVersionVerifyError: "The selected CLI could not be verified at the target version after installation. Check its executable path and version on disk before attempting another upgrade.",
  cliVersionCleanupError: "The installer could not be confirmed stopped. Relay operations remain blocked to prevent concurrent mutation. Stop this installer manually and inspect the installation, then restart Harness. Do not run another upgrade.",
  cliVersionBusyError: "A relay operation or another upgrade is active. Wait for all turns, interactions, logins and switches to finish.",
  cliVersionStaleError: "The connection, account, executable or confirmation changed or expired. Check updates again.",
  cliVersionError: "Could not verify the result. Read the installed version first.",
  cliVersionReadAgain: "Read installed version again",
  cliVersionManifestError: "The official platform archive or manifest could not be verified. Check access to releases.openai.com.",
  cliVersionDownloadError: "WSL could not download the official archive. Check networking, proxy and HTTPS access in the selected distribution.",
  cliVersionIntegrityError: "Archive checksum mismatch. Check for updates again; do not install unverified files.",
  cliVersionPackageError: "The release archive layout or contents are unsupported. Check with the original installer.",
  cliVersionConflictError: "The destination already exists or another installer is running. Wait and check the installed version. Do not delete the directory.",
  cliVersionStorageError: "Could not write the installation. Check permissions and free space in WSL.",
  cliVersionTimeoutError: "The CLI operation timed out. Read the installed version before submitting another upgrade.",
  cliVersionInternalError: "Unexpected Relay maintenance failure. Read the installed version and retain the error code for diagnosis.",
  cliVersionResponseError: "The maintenance response was invalid. Read the installed version before submitting another upgrade.",
  cliVersionTransportError: "Lost the DSH maintenance connection. Reconnect and read the installed version. Installation is not retried automatically.",
  cliVersionRouteError: "The DSH maintenance route is missing. Restart DSH when idle and verify that the new Relay is loaded.",
  cliVersionForbiddenError: "Access denied. Use the authorized local DSH operator page.",
  cliVersionInputError: "Incompatible maintenance request. Refresh the plugin panel and check for updates again.",
  cliVersionCancelledError: "Maintenance request cancelled. Check the installed version first.",
  cliVersionUnavailableError: "No verified WSL Codex executable. Check the distribution and executable path under Connection.",
  studioResolveModelDraft: "Models has unsaved changes. Save or discard them before editing connection settings.",
  studioResolveConnectionDraft: "Connection has unsaved changes. Save or discard them before editing model settings.",
  studioAccount: "Account",
  studioModels: "Models",
  studioNetwork: "Network",
  studioConnection: "Connection",
  studioAccountSummary: "Sign-in, usage and profiles",
  studioSigningIn: "Sign-in in progress",
  studioLoading: "Loading",
  studioConnectionRequired: "Confirm the WSL runtime in Connection first. Account and model settings appear when the runtime is ready.",
  advancedNav: "Advanced",
  advancedDebug: "Advanced debugging",
  advancedDebugDetail: "Trajectory and diagnostic archive",
  statusTitle: "DSH-Codex Relay connection",
  statusLoading: "Loading",
  statusLoadingDetail: "Reading Codex App Server status.",
  statusConnected: "Connected",
  statusNotStarted: "Not started",
  statusStarting: "Starting",
  statusConnectionFailed: "Connection failed",
  questionDeliveryUnknown: "Reply unconfirmed. Check before resending.",
  questionExpired: "Question expired. Reply in chat.",
  questionUnavailable: "Question unavailable. Reply in chat.",
  statusUnavailable: "Codex unavailable",
  statusRebindRequired: "Rebind required",
  studioImport: "Session import",
  studioImportSummary: "Find Codex sessions by workspace",
  importUnavailable: "Session import settings are unavailable.",
  importCatalogLoading: "Loading the workspace list\u2026",
  importCatalogError: "The workspace list is unavailable. Check your connection and try again.",
  importWaitRuntime: "Verify the selected runtime under Connection and wait for pending settings operations to finish.",
  importPreviousBusy: "A previously submitted import is still running. Wait for it to finish before starting another.",
  importRefreshFailed: "The import returned a result, but the session list could not refresh. Reopen the list to check it.",
  importSelectionLimit: "Select at most {limit} sessions per import.",
  importTitle: "Import Codex Sessions",
  importDescription: "Connect existing Codex sessions for this Workspace to DSH.",
  importWorkspaceLabel: "Target Workspace",
  importChooseWorkspace: "Choose the Workspace whose sessions you want to scan and import.",
  importScanAction: "Scan sessions",
  importNoWorkspace: "Open a Workspace before importing Codex sessions.",
  importScanning: "Finding Codex sessions for this Workspace...",
  importEmpty: "No Codex sessions are available for this Workspace.",
  importFound: "Found",
  importExisting: "Existing",
  importRecoverable: "Recoverable",
  importReady: "Ready",
  importCandidates: "Codex sessions available to import",
  importSelected: "Selected",
  importSelectAll: "Select all",
  importClearSelection: "Clear",
  importStatusReady: "Ready",
  importStatusRecoverable: "Recoverable",
  importSelectedAction: "Import selected",
  importImporting: "Importing",
  importComplete: "Selected sessions were imported or already existed.",
  importScanReady: "Scan complete: {count} sessions available to select.",
  importRescanAction: "Rescan sessions",
  importPartial: "Import completed with sessions that need a retry.",
  importImported: "Imported",
  importFailures: "Failed",
  importFailed: "Import failed.",
  close: "Close",
  cancel: "Cancel",
  retry: "Retry",
  runtimeSettingsLoading: "Loading Codex settings\u2026",
  runtimeSettingsUnavailable: "This deployment does not expose Codex settings.",
  runtimeAwaitingApply: "Settings saved or selected; waiting for the selected Linux runtime to acknowledge them. CLI settings and sign-in are unavailable until then.",
  runtimeApplyFailed: "Could not verify the selected Linux runtime. Retry; saved settings are not yet shown as applied.",
  accountProfilesSelected: "Selected \xB7 awaiting runtime",
  runtimeTitle: "DSH-Codex Relay",
  runtimeDescription: "Connect DSH Desktop or Web to the native Codex CLI inside WSL.",
  runtimeMode: "Runtime source",
  runtimeAuto: "Automatic discovery",
  runtimeBundled: "Bundled @openai/codex",
  runtimePath: "Custom executable",
  runtimeWsl: "WSL (Linux-native Codex)",
  wslDistribution: "WSL distribution",
  wslDistributionAuto: "Leave blank for conservative discovery; specify a distribution if discovery is ambiguous.",
  wslCodexExecutable: "Linux Codex executable",
  wslCodexExecutableAuto: "Leave blank to discover native Codex inside the selected distribution.",
  wslCodexHome: "Linux CODEX_HOME",
  wslCodexHomeAuto: "Leave blank for the Linux user\u2019s natural Codex home.",
  wslDefaultCwd: "Linux default working directory",
  wslDefaultCwdAuto: "Leave blank for the Linux user\u2019s home directory.",
  runtimeWslInvalid: "Paths must be blank or absolute Linux paths (starting with /, without backslashes or control characters); distribution names cannot be paths or options.",
  runtimeWslHint: "WSL uses separate Linux Codex state and authentication, with no Windows fallback. Switching runtime domains, distribution, or CODEX_HOME may require restarting DSH.",
  runtimeModeHint: "Automatic discovery checks the local ChatGPT/Codex App, then falls back to the bundled runtime.",
  runtimePathLabel: "Executable path",
  runtimePathPlaceholder: "/Applications/ChatGPT.app/Contents/Resources/codex",
  runtimePathHint: "Use an absolute path to a real executable file.",
  runtimePathRequired: "Enter an executable path or choose another source.",
  runtimeRestartHint: "Native runtime updates wait for active conversations and refresh models. Changes involving WSL state domains may require restarting DSH.",
  runtimeOverridden: "Overridden",
  runtimeReset: "Reset to default",
  runtimeReadOnly: "This deployment stores settings read-only.",
  runtimeExpand: "Show settings",
  runtimeCollapse: "Hide settings",
  runtimeSave: "Save",
  runtimeSaving: "Saving\u2026",
  runtimeDiscard: "Discard",
  runtimeUnsaved: "Unsaved",
  runtimeSaveFailed: "DSH did not confirm the save. Reopen settings and check the current configuration before retrying.",
  relayFastOn: "Codex Fast is on. Click for Standard; Fast may use quota faster.",
  relayFastOff: "Codex Standard speed. Click for Fast; Fast may use quota faster.",
  relayFastBusy: "Switching Codex speed\u2026",
  relayFastReadError: "Codex speed or quota is temporarily unavailable.",
  relayFastWriteError: "Could not change Codex speed. Try again later.",
  relayWeekly: "7d",
  relayFiveHour: "5h",
  relayRemaining: "{percent}% remaining",
  relayResets: "Resets {time}",
  relayContextUsed: "{percent}% of context used",
  relayContextDetail: "Last prompt: {used} / {window} tokens ({percent}% used)",
  relayContextAvailable: "{tokens} tokens available",
  relayContextPanel: "Context usage",
  relayContextLastSample: "Last prompt sample",
  relayContextLastSampleDetail: "Last measured Codex prompt; not a live estimate after its response.",
  relayContextEstimated: "Post-compaction estimate",
  relayContextEstimatedUsed: "Post-compaction context estimate: ~{percent}%",
  relayContextEstimatedDetail: "Post-compaction estimate: {used} / {window} tokens (~{percent}%)",
  relayContextEstimatedSampleDetail: "Codex context recompute after confirmed compaction; not a measured prompt or a live Session prediction.",
  relayContextUnmeasured: "0% (initial display; not yet measured)",
  relayContextUnmeasuredDetail: "No Codex prompt has been sampled. 0% is an initial display; the context window is unknown until the first model request.",
  relayContextChecking: "Checking Codex context; used tokens and window are unknown.",
  relayContextPending: "Waiting for a Codex context sample; used tokens and window are unknown.",
  relayContextCompactionPending: "Codex is compacting context and waiting for a new usage reading.",
  relayContextUnavailable: "No valid context sample for this model; previous model or Session usage is not reused.",
  relayContextUnknownWindow: "\u2014",
  nativeRateTitle: "CLI turn throughput",
  nativeRateCaption: "Turn throughput {rate} tok/s",
  nativeRateUnknown: "Turn throughput: unknown",
  nativeRatePending: "Turn throughput: in progress",
  nativeRateModel: "CLI model",
  nativeRateOutput: "Turn output tokens (including reasoning)",
  nativeRateDuration: "CLI turn wall time",
  nativeRateSeconds: "{seconds}s",
  nativeRatePurpose: "CLI output tokens for this turn (including reasoning) / native CLI turn wall time. Includes waits, tools and retries; measures whole-turn throughput, not pure model generation speed.",
  nativeRatePendingDetail: "The CLI turn is in progress. Native usage and duration are read after completion.",
  nativeRateMissingBaseline: "The resumed turn has no starting cumulative-usage baseline. Waiting for a later fully observed turn.",
  nativeRateMissingDuration: "The CLI did not report a valid turn duration. Throughput is unknown.",
  nativeRateUnavailable: "No complete CLI turn sample with confirmed ownership is available.",
  statsRateCaption: "DSH statistical rate pending",
  statsRateStatisticalTitle: "DSH statistical rate (reference)",
  statsRateStatisticalValue: "{rate} tok/s",
  statsRateStatisticalCaption: "DSH {rate} tok/s (reference)",
  statsRateStatisticalMissingFirst: "First-fragment time not recorded",
  statsRateStatisticalPurpose: "DSH convention: this step\u2019s total output tokens (including reasoning) / observed time from the first stream fragment to final assistant completion. A current connection/model/turn/step statistic, not measured hardware decode speed.",
  statsRateStatisticalSample: "{tokens} total output tokens / {seconds}s (first fragment \u2192 final completion)",
  statsRateStatisticalLegacy: "The older projection has no first-fragment arrival time for this step. Waiting for a new current-request sample; no historical average is borrowed.",
  statsRateReasonMissingFirst: "This step\u2019s first stream-fragment arrival time was not recorded, so DSH statistical TPS is unavailable. Whole-step time or a historical average is not substituted.",
  statsRateReasonInvalidFirst: "The first-fragment time is invalid or not before final assistant completion, so statistical TPS is unavailable for this step.",
  statsRateTitle: "Current model \xB7 current turn rate",
  statsRateScope: "Current connection / model / turn / step only; no historical samples",
  statsRateConnection: "Current connection",
  statsRateRelay: "Dsh-Codex Relay (relay-codex)",
  statsRateConnect: "Codex Connect (openai-codex)",
  statsRateModel: "Current model",
  statsRateTurnStep: "Current turn / step",
  statsRateCoordinates: "Turn {turn} / step {step}",
  statsRateDecode: "Hardware generation/decode speed",
  statsRateUnknown: "Unknown",
  statsRateDecodeUnknown: "Hardware decode speed remains unknown: DSH arrival-time statistics are not an independent model-side generation clock. Statistical TPS is a reference, not a hardware measurement.",
  statsRateHistoricalNotice: "Stock model/tool time, turn/step counts, TTFT, billed tokens and cache hit cover session history and may span models. TTFT measures waiting for the first visible stream fragment, not hardware first-token generation.",
  statsRateReference: "Current-step non-reasoning throughput reference",
  statsRateReferenceValue: "{rate} tok/s (reference)",
  statsRateReferencePurpose: "Non-reasoning output tokens (provider billing scope; may include tool calls) / whole-step elapsed time (including wait, thinking and native tools); not model generation speed.",
  statsRateReferenceSample: "{tokens} non-reasoning output tokens / {seconds}s",
  statsRateReferenceUnknown: "Insufficient or unconfirmed sample; no numbers borrowed from an old model, turn, step or connection.",
  statsRateCoverage: "Current-turn sample coverage",
  statsRateCoverageValue: "{matched} matched steps \xB7 {timed} whole-step timed \xB7 {known} known output usage",
  statsRateReasonMissingRoute: "The current request connection/model is not confirmed; its whole-step reference is unavailable.",
  statsRateReasonUnsupportedRoute: "This connection does not provide the Codex whole-step reference contract.",
  statsRateReasonMissingSession: "The sample lacks a current Session identity, so its owner cannot be confirmed.",
  statsRateReasonNoStep: "No current-model turn/step sample is confirmed yet; waiting for complete request boundaries.",
  statsRateReasonPending: "This step is still in progress. A reference requires settled completion and its own usage.",
  statsRateReasonRouteMismatch: "The sample belongs to another connection/model; its numbers are not reused for this selection.",
  statsRateReasonSessionMismatch: "The sample belongs to another Session; its usage and time are not reused.",
  statsRateReasonEpochMismatch: "The sample request generation does not match this scope; waiting for the current request projection.",
  statsRateReasonSelectionChanged: "The connection, model or Session selection generation changed; waiting for a new request sample, not reusing an old step.",
  statsRateReasonHistorical: "The sample comes from history or a pre-import segment, not the current-model turn.",
  statsRateReasonMissingBoundary: "Complete start/completion boundaries were not paired for this step. Whole-step reference time is unavailable; output tokens are not assumed zero.",
  statsRateReasonAmbiguousStep: "Step boundaries are ambiguous, so this whole-step sample cannot be safely attributed.",
  statsRateReasonRetryParallel: "Retry or parallel samples were detected and are not combined into one step reference.",
  statsRateReasonInterrupted: "This step did not settle normally, so a complete elapsed-time reference is unavailable.",
  statsRateReasonMissingUsage: "Complete output usage is missing for this step; unknown is not zero throughput.",
  statsRateReasonInvalidUsage: "Step usage fields failed consistency checks and are not used to estimate a reference.",
  statsRateReasonMissingReasoning: "The provider did not report this step\u2019s reasoning tokens. Non-reasoning output cannot be separated reliably; unknown is not zero.",
  statsRateReasonMissingTiming: "A valid step start or settled-completion time is missing; whole-step reference time cannot be calculated.",
  statsRateReasonInvalidTiming: "Step timestamps are invalid or elapsed time is not positive, so no reference is calculated.",
  statsRateReasonMissingProvenance: "The step sample lacks confirmed ownership or required fields; waiting for a complete matching projection.",
  statsRateReasonNoClock: "This sample lacks the independent timing evidence required for a reference; no Session average is borrowed.",
  statsRateReasonNoOutput: "Reported non-reasoning output is zero for this step, so a positive throughput reference is unavailable.",
  wslConnectionTitle: "WSL connection",
  wslDiscoveryNote: "Leave paths blank to discover Codex in the selected distribution and use its Linux home.",
  wslAdvanced: "Advanced paths",
  wslNotSelected: "WSL is not selected. Save this connection to enable Linux Codex.",
  networkTitle: "Network proxy",
  networkDescription: "Applies only to the Linux Codex process; account profiles, threads and global networking are unchanged. Without an explicit proxy, TUN/VPN routing still applies.",
  networkMode: "Connection mode",
  networkModeInherit: "Inherit Linux environment",
  networkModeDirect: "No explicit proxy",
  networkModeProxy: "Use a proxy",
  networkAddress: "Custom proxy address",
  networkAddressHint: "Use an HTTP(S) origin without credentials, a path, query, or fragment.",
  networkApplied: "Currently applied",
  networkSaved: "Saved settings",
  networkUnknown: "Not yet verified",
  networkAwaitingApply: "Saved network settings are not yet acknowledged by Linux. The applied value above remains authoritative.",
  networkRuntimePending: "Saved, waiting for Linux to apply this setting. Any active conversations must finish before switching. Not yet applied.",
  networkDisabled: "Connect and verify the Linux runtime first. Controls are unavailable during sign-in, settings saves, or read-only access.",
  networkTest: "Test selected connection",
  networkTesting: "Testing\u2026",
  networkDetect: "Detect proxy addresses",
  networkDetecting: "Detecting\u2026",
  networkDetectionHint: "Checks only the saved address and fixed local loopback addresses (up to 5); no LAN scanning.",
  networkResults: "Connection test results",
  networkReachable: "Network transport is reachable; this does not confirm account or model authorization.",
  networkUpstreamAuth: "Network transport is reachable, but the upstream requires authentication or denies access. Account and model authorization are not confirmed.",
  networkProxyAuth: "The proxy requires authentication; this candidate cannot be used.",
  networkDnsFailure: "DNS resolution failed.",
  networkConnectionRefused: "Connection refused.",
  networkTimeout: "Connection timed out.",
  networkTlsFailure: "Secure connection validation failed.",
  networkConnectFailure: "Connection failed.",
  networkInvalid: "Enter a valid HTTP(S) origin without credentials, a path, query, or fragment.",
  networkHttpStatus: "HTTP {status}",
  networkUseProxy: "Use this proxy",
  networkSelectedProxy: "Proxy selected",
  networkRestoreInheritance: "Restore Linux environment inheritance",
  networkTestRequired: "Activating a proxy requires testing the exact address in the same Linux runtime. Retest after editing the address, switching runtimes, or closing the panel.",
  networkUnsaved: "Network changes are not saved. Saving keeps all other settings drafts.",
  networkRequestFailed: "Connection check could not complete. Try again.",
  networkInvalidResponse: "The returned address or runtime did not match; results were not accepted. Test again.",
  networkSaveFailed: "Network settings were not accepted. Other settings drafts are unchanged.",
  cliSettingsTitle: "Codex CLI defaults",
  cliFetchModels: "Fetch models",
  cliFetchingModels: "Fetching\u2026",
  cliFetchModelsHint: "Fetch models supported by this account in Linux Codex",
  cliModelFetchFailed: "Model fetch failed; retry.",
  cliModelCatalogEmpty: "The current account returned an empty model catalog.",
  cliModelCatalogUpdated: "Read {count} visible models. Choose a model and effort, then save.",
  cliModelCatalogFresh: "Read {count} visible models from the refreshed Codex catalog. Defaults change only after you select and save.",
  cliModelCatalogCached: "An online refresh was not confirmed. The {count} visible models returned by Codex may be cached. Try fetching again later.",
  cliContextTitle: "Context configuration",
  cliContextWindow: "Context window tokens",
  cliAutoCompactLimit: "Auto-compact threshold tokens",
  cliAutoCompactScope: "Auto-compact accounting scope",
  cliAutoCompactTotal: "Total tokens",
  cliAutoCompactBodyAfterPrefix: "Body after prefix",
  cliContextInherited: "Inherit Codex default",
  cliContextHint: "Leave blank to inherit native Codex defaults; changes mainly affect new CLI threads.",
  cliContextInvalid: "Enter positive whole numbers; auto-compact threshold must be below the configured context window.",
  cliSettingsDetected: "Connected: {distribution} \xB7 {version}",
  cliSettingsLoading: "Loading CLI settings\u2026",
  cliSettingsUnavailable: "Connect WSL Codex before reading CLI settings.",
  cliSettingsFailed: "Could not read or save CLI settings. Try again.",
  cliSettingsModel: "Model",
  cliSettingsEffort: "Reasoning effort",
  cliEffortUnsupported: "This level does not match the model. Select another or choose \u201CUse Codex default\u201D.",
  cliSettingsTier: "Service tier",
  cliSettingsStandard: "Standard",
  cliSettingsDefault: "Use Codex default",
  cliSettingsSave: "Save CLI settings",
  cliSettingsOverrideHint: "The DSH Session model selector and Fast toggle override these CLI defaults.",
  authTitle: "Linux Codex sign-in",
  authMode: "Connection mode",
  authSwitchBusy: "An active task or operation is preventing the switch. Wait for it to finish, then try again.",
  authSwitching: "Checking and switching account\u2026",
  authSwitchNotSubmitted: "The account switch was not submitted.",
  authTarget: "Return to: ",
  authDefault: "Default connection (for a named subscription, choose its profile below once)",
  authApiPrivate: "Viewing requires the local browser owner. Check the dedicated API profile and private directory and file permissions, then refresh status.",
  authModeSubscription: "ChatGPT subscription",
  authModeApi: "OpenAI API",
  authModeHint: "Switch without losing either login or key. API usage is billed separately. Finish active work first, then start a new session after switching.",
  authChooseApi: "Multiple API profiles are available. Choose one below to use it for future switches.",
  authApiReveal: "Show full key",
  authApiHide: "Hide key",
  authApiRevealHint: "Select the full key below. It clears within 30 seconds, on focus loss or when leaving this page.",
  authApiRevealError: "Unable to show the key safely. Check the private profile and refresh status.",
  authApiSetup: "How do I use a separate OpenAI API key?",
  authApiCreate: "Keep ChatGPT signed in. In the selected WSL distribution with official Codex and Python 3, run this once to create a private directory. If it already exists, check its purpose; never overwrite another login.",
  authApiSelect: "Choose Add profile below. Paste the printed absolute path into CODEX_HOME, save, then select Use this profile. Once connected, choose Use OpenAI API key. Entry requires an idle, signed-out profile, a local owner, standard launch arguments and a policy allowing keys. Select the previous profile or Use default connection to return.",
  authApiLabel: "OpenAI API key",
  authApiReady: "Separate API profile selected. No key connected. This profile is pay-as-you-go and billed separately from ChatGPT; weekly account quota and API remaining balance are not shown once connected.",
  authApiOpen: "Use OpenAI API key",
  authApiConnect: "Save in Linux Codex and connect",
  authApiBilling: "API usage is pay-as-you-go and billed separately from ChatGPT; no API quota or balance is shown in this mode. The official CLI stores the key in plain text in this private profile\u2019s auth.json. Use only trusted WSL, official CLI installations and projects.",
  authApiDisconnect: "Delete local API key",
  authApiDisconnectHint: "This deletes the saved key in this WSL profile. It cannot be recovered here. To switch, choose ChatGPT subscription above instead. This does not revoke the key at OpenAI.",
  authApiConfirm: "Confirm local key deletion",
  authApiInvalid: "Enter a complete key starting with sk- without spaces.",
  authApiError: "Change not confirmed. Refresh status and check the selected profile and login policy before retrying.",
  authApiBusy: "Codex is busy. Refresh status when idle.",
  accountProfilesDefault: "Use default connection",
  authDescription: "Sign in through the official Codex App Server in WSL. Only Linux Codex stores credentials.",
  authLoading: "Reading Codex sign-in status\u2026",
  authSignedOut: "Not signed in with ChatGPT.",
  authDeviceCode: "Sign in with device code (recommended)",
  authBrowser: "Sign in with browser",
  authStarting: "Starting official sign-in\u2026",
  authPendingDevice: "Open the verification page and enter this device code there.",
  authPendingBrowser: "Complete the official Codex sign-in in your browser.",
  authCode: "Device code",
  authOpenVerification: "Open verification page",
  authOpenBrowser: "Open sign-in page",
  authCancel: "Cancel sign-in",
  authCanceling: "Canceling\u2026",
  authSignedIn: "Signed in with ChatGPT",
  authEmail: "Account",
  authPlan: "Plan",
  authApiKeyActive: "API key configured in Linux Codex. API usage is pay-as-you-go and billed separately from ChatGPT; weekly account quota and API remaining balance are not shown in this mode. This local status does not verify the key, balance or model access. Switch profiles below to change accounts.",
  authUnavailable: "Connect WSL Codex before signing in.",
  authDenied: "The selected Codex configuration does not allow ChatGPT sign-in.",
  authFailed: "Sign-in did not complete. Try again.",
  authCanceled: "Sign-in canceled.",
  authReadError: "Could not read Codex sign-in status. Try again.",
  authSessionExpired: "Your DSH session has expired (401). Reconnect to local DSH and try again.",
  authOwnerRequired: "DSH denied the account request (403). Use the local desktop app or a signed-in local owner page.",
  authServiceError: "Cannot reach the Relay account service in DSH. Check that the plugin is enabled and reconnect to DSH.",
  authStatusInvalid: "Relay returned an invalid account response. Check that client and host plugin versions match.",
  authReadTimeout: "The account status read timed out. Refresh status later without signing in again.",
  authNativeError: "Relay is connected, but Linux Codex could not return account information. Check the runtime in Connection and refresh status.",
  authStartError: "Could not start Codex sign-in. Try again later.",
  authCancelError: "Could not cancel sign-in. Try again later.",
  authUnsafeUrl: "Codex returned an unsafe sign-in address; it was not opened.",
  authRetry: "Refresh status",
  authReadSuccess: "\u2713 Local status read successfully. Linux Codex sign-in only; no online validation.",
  authReadFailed: "The selected Linux Codex runtime is not ready. Check Connection and try again.",
  cliApiLocal: "Local CLI catalog only. Fetch models uses the key in this profile to check the official OpenAI catalog.",
  cliApiOnline: "\u2713 OpenAI listed {total} models online. {count} match the {native} visible CLI models. Only matches are shown. Levels come from the CLI; no model call or balance check was made.",
  cliApiNoMatch: "No matches. Check API project permissions and CLI version. Nothing was switched.",
  cliApiNetwork: "Online lookup failed. Check WSL networking and certificates. Only credential-free HTTP CONNECT proxies are supported.",
  cliApiDenied: "OpenAI denied catalog access. Check the key and model read permissions for this project.",
  cliApiLimit: "OpenAI rate limited this request. Try again later.",
  cliApiProfile: "Check the trusted private API profile, sign-in, directory and credential file permissions.",
  cliApiFailed: "Online lookup failed. The previous catalog is unchanged and does not confirm current access.",
  cliApiEffortInvalid: "This API model does not support the previous reasoning level. Select a supported level or use the Codex default.",
  authAccountSummary: "Current account",
  authAccountActive: "Active",
  authRefresh: "Refresh account and quota",
  authRefreshing: "Refreshing account and quota\u2026",
  authRefreshError: "Could not refresh account and quota. Try again later.",
  authQuotaRefreshed: "Account and quota status refreshed.",
  authSignOut: "Sign out",
  authSignOutConfirm: "Sign out from this Linux Codex account?",
  authSignOutDetail: "This removes the account from the current Linux Codex runtime.",
  authConfirmSignOut: "Confirm sign out",
  authSigningOut: "Signing out\u2026",
  authLogoutError: "Could not sign out. Try again later.",
  authNativeSessionsUnavailable: "Native account session management is unavailable for this runtime.",
  accountProfilesTitle: "Linux account profiles",
  accountProfilesDescription: "Each profile stores only WSL connection values and an isolated CODEX_HOME path; it stores no credentials.",
  accountProfilesCurrentTitle: "Current state domain",
  accountProfilesCurrentDescription: "The default connection uses existing WSL settings. Completed threads remain in their original state domain.",
  accountProfilesSavedTitle: "Saved profiles",
  accountProfilesEmpty: "No isolated account profiles are saved yet.",
  accountProfilesActive: "Active",
  accountProfilesUse: "Use this profile",
  accountProfilesEdit: "Edit",
  accountProfilesRemove: "Remove",
  accountProfilesAdd: "Add profile",
  accountProfilesEditTitle: "Edit Linux account profile",
  accountProfilesAddTitle: "Add Linux account profile",
  accountProfilesName: "Local name",
  accountProfilesDistribution: "WSL distribution",
  accountProfilesExecutable: "Linux Codex executable (optional)",
  accountProfilesHome: "Isolated Linux CODEX_HOME",
  accountProfilesDefaultCwd: "Default Linux working directory (optional)",
  accountProfilesSave: "Save profile",
  accountProfilesSaveBlocked: "Profile saving is temporarily blocked. Finish pending actions or resolve other unsaved changes, then retry.",
  accountProfilesSaveInvalid: "The profile is invalid. Check its name, distribution and Linux paths, then retry.",
  accountProfilesSaveLimit: "You can save up to 12 profiles. Remove an unused profile first.",
  accountProfilesDuplicateName: "Another profile already uses this name. Choose a different name.",
  accountProfilesDuplicateLocation: "Another profile already uses this CODEX_HOME in this distribution. Choose an isolated directory.",
  accountProfilesSaveFailed: "The profile was not saved. Retry; your draft has been kept.",
  accountProfilesSaveDisposed: "This settings panel has stopped saving. Reopen it and retry.",
  accountProfilesCancel: "Cancel",
  accountProfilesRemoveConfirm: "Remove this profile?",
  accountProfilesRemoveDetail: "This does not delete Linux directories, Codex login, credentials, or threads.",
  accountProfilesConfirmRemove: "Confirm removal",
  accountProfilesReadOnly: "Settings are read-only, so account profiles cannot be managed.",
  accountProfilesGuidance: "CODEX_HOME must already be an existing isolated Linux directory; Codex owns authentication.",
  accountProfilesInvalidName: "Name must be 1\u201364 non-control characters and must not duplicate another name.",
  accountProfilesInvalidDistribution: "Choose a valid nonempty WSL distribution name.",
  accountProfilesInvalidHome: "Enter an existing absolute Linux CODEX_HOME that is not reused by another profile.",
  accountProfilesInvalidExecutable: "Leave the Codex executable blank or enter an absolute Linux path.",
  accountProfilesInvalidDefaultCwd: "Leave the default working directory blank or enter an absolute Linux path.",
  accountProfilesSwitchWarning: "Switching restarts Linux Codex and changes the account and billing for all Relay use. API usage is billed separately. Existing threads remain in their original state domain.",
  accountProfilesLoginPending: "Official Codex sign-in is still pending; cancel or finish it before switching profiles."
};

// codex-import-contract.mjs
var CODEX_IMPORT_PATH = "/api/relay/codex/import";

// src/client/workspace-import-client.mjs
function resolveImportWorkspace(workspaces, sessions) {
  const current = sessions?.current;
  if (current !== void 0) {
    const owner = workspaces?.items?.find((workspace) => workspace.sessionIds?.includes(current));
    if (owner) return owner;
  }
  const recent = workspaces?.recentWorkspaceId;
  return workspaces?.items?.find((workspace) => workspace.workspaceId === recent) ?? null;
}
async function scanCodexWorkspace(cwd, fetchImpl = fetch) {
  const response = await fetchImpl(CODEX_IMPORT_PATH, requestInit("scan", cwd));
  const body = await readJsonResponse(response);
  if (!response.ok) throw new Error(body?.message ?? `Codex import scan failed with HTTP ${response.status}`);
  return body;
}
async function importCodexWorkspace(cwd, { threadIds, onProgress } = {}, fetchImpl = fetch) {
  const response = await fetchImpl(CODEX_IMPORT_PATH, requestInit("import", cwd, threadIds));
  if (!response.ok) {
    const body = await readJsonResponse(response);
    throw new Error(body?.message ?? `Codex import failed with HTTP ${response.status}`);
  }
  let completed = null;
  for await (const frame of ndjsonFrames(response.body)) {
    if (frame?.type === "progress") onProgress?.(frame);
    if (frame?.type === "complete") completed = frame.result;
    if (frame?.type === "error") throw new Error(frame.message ?? "Codex import failed");
  }
  if (completed === null) throw new Error("Codex import response ended before completion");
  return completed;
}
async function refreshImportedWorkspace(sessions, workspaces) {
  await sessions.refresh();
  if (typeof workspaces.refresh === "function") {
    await workspaces.refresh();
  }
}
async function* ndjsonFrames(body) {
  if (!body || typeof body.getReader !== "function") throw new Error("Codex import response has no readable body");
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      let newline = buffer.indexOf("\n");
      while (newline !== -1) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line) yield parseFrame(line);
        newline = buffer.indexOf("\n");
      }
      if (done) break;
    }
    const finalLine = buffer.trim();
    if (finalLine) yield parseFrame(finalLine);
  } finally {
    reader.releaseLock();
  }
}
function requestInit(action, cwd, threadIds) {
  return {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      action,
      cwd,
      ...threadIds === void 0 ? {} : { threadIds }
    })
  };
}
async function readJsonResponse(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}
function parseFrame(line) {
  try {
    return JSON.parse(line);
  } catch {
    throw new Error("Codex import returned malformed progress data");
  }
}

// src/client/workspace-import-controller.ts
var MAX_IMPORT_SELECTION = 100;
var blank = () => ({
  phase: "idle",
  summary: null,
  candidates: [],
  selected: /* @__PURE__ */ new Set(),
  progress: null,
  result: null,
  error: "",
  refreshFailed: false
});
var WorkspaceImportController = class {
  constructor(src) {
    this.src = src;
    this.sync();
    this.off = [src.workspaces, src.sessions, src.runtime].map((source2) => source2.subscribe(() => this.sync()));
  }
  state = {
    ...blank(),
    workspaces: [],
    target: null,
    scope: "",
    catalog: "loading",
    enabled: false,
    writable: false,
    importBusy: false
  };
  chosenId = null;
  generation = 0;
  disposed = false;
  upgrades = /* @__PURE__ */ new Set();
  listeners = /* @__PURE__ */ new Set();
  off;
  subscribe = (listener) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  getSnapshot = () => this.state;
  isImportBusy = () => this.state.importBusy;
  publish(patch) {
    if (this.disposed) return;
    this.state = { ...this.state, ...patch };
    for (const fn of this.listeners) fn();
  }
  sync() {
    if (this.disposed) return;
    const list = this.src.workspaces.getSnapshot(), runtime = this.src.runtime.getSnapshot();
    const catalog = list.state === "error" ? "error" : list.state === "loading" || list.phase === "pending" ? "loading" : "ready";
    const chosen = list.items.find((w) => w.workspaceId === this.chosenId);
    if (!chosen && catalog === "ready") this.chosenId = null;
    const target = chosen ?? resolveImportWorkspace(list, this.src.sessions.getSnapshot()) ?? list.items[0] ?? null;
    const enabled = !!(catalog === "ready" && runtime.available && runtime.runtimeApplied && !runtime.dirty && !runtime.profileActiveChanging && !runtime.loginPending && !runtime.saving && !runtime.profilesSaving && !runtime.cliSaving && !runtime.network?.saving && !this.upgrades.size);
    const scope = JSON.stringify([
      target?.workspaceId,
      target?.path,
      runtime.activeProfileId,
      runtime.runtimeIdentity,
      runtime.wslDistribution,
      runtime.wslCodexExecutable,
      runtime.wslCodexHome,
      runtime.wslDefaultCwd,
      catalog,
      enabled,
      runtime.writable
    ]);
    const changed = scope !== this.state.scope;
    if (changed) this.generation++;
    if (changed || target !== this.state.target || list.items !== this.state.workspaces) {
      this.publish({ ...changed ? blank() : {}, workspaces: list.items, target, scope, catalog, enabled, writable: runtime.writable });
    }
  }
  setUpgradeBusy(busy, owner) {
    if (busy) this.upgrades.add(owner);
    else this.upgrades.delete(owner);
    this.sync();
  }
  choose(id2) {
    if (this.disposed || this.state.importBusy || !this.src.workspaces.getSnapshot().items.some((w) => w.workspaceId === id2)) return;
    this.chosenId = id2;
    this.sync();
  }
  select(scope, selected) {
    this.sync();
    if (this.disposed || this.state.scope !== scope || this.state.phase !== "summary") return;
    this.publish({ selected: new Set(this.state.candidates.filter((c) => selected.has(c.id)).map((c) => c.id)) });
  }
  current(generation) {
    this.sync();
    return !this.disposed && generation === this.generation;
  }
  async scan(scope) {
    this.sync();
    const { target, enabled, phase, importBusy } = this.state;
    if (this.disposed || !target?.path || scope !== this.state.scope || !enabled || importBusy || phase === "scanning") return;
    this.chosenId = target.workspaceId;
    const generation = ++this.generation;
    this.publish({ ...blank(), phase: "scanning" });
    try {
      const { workspace, summary, candidates } = await this.src.scan(target.path);
      if (!this.current(generation)) return;
      if (workspace?.path !== target.path || !summary || !Array.isArray(candidates) || candidates.some((c) => !c || typeof c.id !== "string" || !c.id.trim() || !["ready", "recoverable"].includes(c.status)) || new Set(candidates.map((c) => c.id)).size !== candidates.length) throw Error("Invalid Codex scan response");
      this.publish({ phase: "summary", summary, candidates, selected: new Set(candidates.slice(0, MAX_IMPORT_SELECTION).map((c) => c.id)) });
    } catch (error) {
      if (this.current(generation)) this.publish({ phase: "error", error: messageOf(error) });
    }
  }
  async importSelected(scope) {
    this.sync();
    const { target, phase, enabled, writable, candidates, selected, importBusy } = this.state;
    const ids = candidates.filter((c) => selected.has(c.id)).map((c) => c.id);
    if (this.disposed || !target?.path || scope !== this.state.scope || !enabled || !writable || importBusy || phase !== "summary" || !ids.length || ids.length > MAX_IMPORT_SELECTION) return;
    const generation = ++this.generation;
    this.publish({ phase: "importing", importBusy: true, error: "", progress: {
      completed: 0,
      total: ids.length,
      found: ids.length,
      imported: 0,
      existing: 0,
      failed: 0,
      failures: []
    } });
    try {
      const result = await this.src.run(target.path, ids, (progress) => {
        if (this.current(generation)) this.publish({ progress });
      });
      if (!this.current(generation)) return;
      let refreshFailed = false;
      try {
        await this.src.refresh();
      } catch {
        refreshFailed = true;
      }
      if (this.current(generation)) this.publish({ phase: "complete", result, refreshFailed });
    } catch (error) {
      if (this.current(generation)) this.publish({ phase: "error", error: messageOf(error) });
    } finally {
      this.publish({ importBusy: false });
    }
  }
  dispose() {
    this.disposed = true;
    this.generation++;
    for (const off of this.off) off();
    this.listeners.clear();
  }
};
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

// codex-sync-contract.mjs
var CODEX_SYNC_PATH = "/api/relay/codex/sync";

// src/client/session-open-sync.mjs
var DSH_CURRENT_SESSION_STORAGE_KEY = "dsh.sessions.current";
function observeSessionOpen(currentProvideInfo, syncSession, onError = console.warn, readFallbackSessionId = readPersistedDshCurrentSessionId) {
  let disposed = false;
  let selectedSessionId = null;
  let selectionRevision = 0;
  let latestOperation = null;
  const runSync = async (sessionId, revision) => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        await syncSession(sessionId, () => !disposed && selectionRevision === revision && selectedSessionId === sessionId);
        return;
      } catch (error) {
        if (disposed) return;
        const stillSelected = selectionRevision === revision && selectedSessionId === sessionId;
        if (!stillSelected || attempt === 1) {
          if (stillSelected) selectedSessionId = null;
          onError(error);
          return;
        }
      }
    }
  };
  const reconcile = () => {
    if (disposed) return;
    const sessionId = currentProvideInfo.getSnapshot()?.sessionId ?? readFallbackSessionId() ?? null;
    if (sessionId === null && latestOperation !== null) return;
    if (sessionId === selectedSessionId) return;
    selectedSessionId = sessionId;
    selectionRevision += 1;
    if (sessionId === null) return;
    const revision = selectionRevision;
    const operation = runSync(String(sessionId), revision);
    latestOperation = operation;
    void operation.finally(() => {
      if (latestOperation === operation) latestOperation = null;
    });
  };
  const unsubscribe = currentProvideInfo.subscribe(reconcile);
  reconcile();
  return () => {
    disposed = true;
    selectionRevision += 1;
    selectedSessionId = null;
    unsubscribe();
  };
}
async function syncOpenedCodexSession(sessionId, fetchImpl = fetch) {
  const response = await fetchImpl(CODEX_SYNC_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sessionId })
  });
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new Error(body?.message ?? `Codex history sync failed with HTTP ${response.status}`);
  }
  if (body?.status !== "synced" && body?.status !== "not-imported") {
    throw new Error("Codex history sync returned an invalid response");
  }
  return body;
}
async function syncOpenedCodexSessionAndRefresh(sessionId, refreshSessions, fetchImpl = fetch, openSession = null, writeCurrentSessionId = writePersistedDshCurrentSessionId, isLatestSelection = () => true) {
  const result = await syncOpenedCodexSession(sessionId, fetchImpl);
  const rebuiltSessionId = typeof result.rebuiltSessionId === "string" && result.rebuiltSessionId.trim() ? result.rebuiltSessionId : null;
  if (result.status === "synced" && (result.projectedMessages > 0 || rebuiltSessionId !== null)) {
    await refreshSessions();
  }
  if (rebuiltSessionId !== null && isLatestSelection()) {
    writeCurrentSessionId(rebuiltSessionId);
    try {
      await openSession?.(rebuiltSessionId);
    } catch (error) {
      if (!isLatestSelection()) return result;
      await refreshSessions();
      if (!isLatestSelection()) return result;
      await openSession?.(rebuiltSessionId);
    }
  }
  return result;
}
function readPersistedDshCurrentSessionId(storage = browserStorage()) {
  try {
    const raw = storage?.getItem?.(DSH_CURRENT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return typeof parsed?.sessionId === "string" && parsed.sessionId.trim() ? parsed.sessionId : null;
  } catch {
    return null;
  }
}
function writePersistedDshCurrentSessionId(sessionId, storage = browserStorage()) {
  const candidate = typeof sessionId === "string" ? sessionId.trim() : "";
  if (!candidate) return;
  try {
    storage?.setItem?.(DSH_CURRENT_SESSION_STORAGE_KEY, JSON.stringify({ sessionId: candidate }));
  } catch {
  }
}
function browserStorage() {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

// src/client/compatible-runtime.ts
function conversationEvents(ctx) {
  const events = ctx.get("uiConversation")?.events ?? ctx.get("conversationEvents");
  if (!events) throw new Error("DSH conversation events service is unavailable");
  return events;
}
function withConversationRuntime(ctx, setup) {
  const current = ctx.inject(["uiConversation", "modelDirectories"], (inner) => setup(inner));
  const legacy = ctx.inject(["conversationEvents"], (inner) => {
    if (inner.get("uiConversation")) return;
    return setup(inner);
  });
  return () => {
    void current.dispose();
    void legacy.dispose();
  };
}

// src/client/CodexCard.tsx
var import_react12 = require("react");

// src/client/WorkspaceImportAction.tsx
var import_react8 = require("react");

// src/client/workspace-import-ui-policy.mjs
function workspaceImportUpdatedAtDate(value) {
  if (value === null || value === void 0) return null;
  const milliseconds = typeof value === "number" && Number.isFinite(value) && Math.abs(value) < 1e12 ? value * 1e3 : value;
  const date = new Date(milliseconds);
  return Number.isNaN(date.getTime()) ? null : date;
}

// src/client/WorkspaceImportAction.module.css.classes.json
var WorkspaceImportAction_module_css_classes_default = {
  accentValue: "MJ4r_a_accentValue",
  body: "MJ4r_a_body",
  candidateBody: "MJ4r_a_candidateBody",
  candidateHeading: "MJ4r_a_candidateHeading",
  candidates: "MJ4r_a_candidates",
  dangerValue: "MJ4r_a_dangerValue",
  dialog: "MJ4r_a_dialog",
  error: "MJ4r_a_error",
  failures: "MJ4r_a_failures",
  message: "MJ4r_a_message",
  metric: "MJ4r_a_metric",
  metrics: "MJ4r_a_metrics",
  partial: "MJ4r_a_partial",
  progress: "MJ4r_a_progress",
  progressCopy: "MJ4r_a_progressCopy",
  selectionToolbar: "MJ4r_a_selectionToolbar",
  success: "MJ4r_a_success",
  summary: "MJ4r_a_summary",
  workspace: "MJ4r_a_workspace",
  workspaceChoice: "MJ4r_a_workspaceChoice",
  workspacePath: "MJ4r_a_workspacePath"
};

// src/client/CodexCard.module.css.classes.json
var CodexCard_module_css_classes_default = {
  advanced: "ytd_GW_advanced",
  badge: "ytd_GW_badge",
  badges: "ytd_GW_badges",
  body: "ytd_GW_body",
  card: "ytd_GW_card",
  chevron: "ytd_GW_chevron",
  chevronOpen: "ytd_GW_chevronOpen",
  cliGrid: "ytd_GW_cliGrid",
  cliSection: "ytd_GW_cliSection",
  contextBlock: "ytd_GW_contextBlock",
  contextGrid: "ytd_GW_contextGrid",
  contextTitle: "ytd_GW_contextTitle",
  description: "ytd_GW_description",
  discard: "ytd_GW_discard",
  error: "ytd_GW_error",
  failed: "ytd_GW_failed",
  field: "ytd_GW_field",
  footer: "ytd_GW_footer",
  grid: "ytd_GW_grid",
  header: "ytd_GW_header",
  headText: "ytd_GW_headText",
  hint: "ytd_GW_hint",
  input: "ytd_GW_input",
  label: "ytd_GW_label",
  legacySection: "ytd_GW_legacySection",
  name: "ytd_GW_name",
  readOnly: "ytd_GW_readOnly",
  reset: "ytd_GW_reset",
  resolvedPath: "ytd_GW_resolvedPath",
  save: "ytd_GW_save",
  sectionTitle: "ytd_GW_sectionTitle",
  select: "ytd_GW_select"
};

// src/client/WorkspaceImportAction.tsx
var import_jsx_runtime6 = require("react/jsx-runtime");
function WorkspaceImportPanel({ controller, t }) {
  const view = (0, import_react8.useSyncExternalStore)(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const { target, scope, phase, selected, result, importBusy } = view;
  const id2 = (0, import_react8.useId)();
  const tooMany = selected.size > MAX_IMPORT_SELECTION;
  const retry = phase === "error" || phase === "complete" && result && result.failed > 0;
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("section", { className: CodexCard_module_css_classes_default.legacySection, "aria-label": t("importTitle"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(LegacyStyles, { name: "WorkspaceImportAction" }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h3", { className: CodexCard_module_css_classes_default.sectionTitle, children: t("importTitle") }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("importDescription") }),
    view.catalog !== "ready" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t(view.catalog === "error" ? "importCatalogError" : "importCatalogLoading") }) : target ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: id2, children: t("importWorkspaceLabel") }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "select",
        {
          className: CodexCard_module_css_classes_default.select,
          id: id2,
          value: target.workspaceId,
          disabled: importBusy,
          "aria-describedby": `${id2}-path`,
          onChange: (event) => controller.choose(event.currentTarget.value),
          children: view.workspaces.map((w) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("option", { value: w.workspaceId, children: w.title }, w.workspaceId))
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("code", { id: `${id2}-path`, className: WorkspaceImportAction_module_css_classes_default.workspacePath, children: target.path })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("importNoWorkspace") }),
    view.catalog === "ready" && !view.enabled && target && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("importWaitRuntime") }),
    phase === "scanning" && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("importScanning") }),
    phase === "summary" && view.summary && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      SummaryView,
      {
        summary: view.summary,
        candidates: view.candidates,
        selectedIds: selected,
        onSelectionChange: (ids) => controller.select(scope, ids),
        t
      }
    ),
    tooMany && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.error, role: "alert", children: t("importSelectionLimit", { limit: MAX_IMPORT_SELECTION }) }),
    phase === "importing" && view.progress && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ProgressView, { progress: view.progress, t }),
    importBusy && phase !== "importing" && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("importPreviousBusy") }),
    phase === "complete" && result && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(ResultView, { result, t }),
    view.refreshFailed && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.error, role: "alert", children: t("importRefreshFailed") }),
    phase === "error" && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.error, role: "alert", children: view.error || t("importFailed") }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: CodexCard_module_css_classes_default.footer, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "button",
        {
          type: "button",
          className: phase === "summary" ? CodexCard_module_css_classes_default.discard : CodexCard_module_css_classes_default.save,
          disabled: !target || !view.enabled || phase === "scanning" || importBusy,
          onClick: () => void controller.scan(scope),
          children: t(retry ? "importRescanAction" : "importScanAction")
        }
      ),
      phase === "summary" && view.candidates.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
        "button",
        {
          type: "button",
          className: CodexCard_module_css_classes_default.save,
          disabled: !view.enabled || !view.writable || importBusy || selected.size === 0 || tooMany,
          onClick: () => void controller.importSelected(scope),
          children: t("importSelectedAction")
        }
      )
    ] })
  ] });
}
function SummaryView({
  summary,
  candidates,
  selectedIds,
  onSelectionChange,
  t
}) {
  const select = (id2, checked) => {
    const next = new Set(selectedIds);
    if (checked) next.add(id2);
    else next.delete(id2);
    onSelectionChange(next);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: WorkspaceImportAction_module_css_classes_default.summary, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("importScanReady", { count: candidates.length }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("dl", { className: WorkspaceImportAction_module_css_classes_default.metrics, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Metric, { label: t("importFound"), value: summary.found }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Metric, { label: t("importExisting"), value: summary.existing }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Metric, { label: t("importRecoverable"), value: summary.recoverable }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Metric, { label: t("importReady"), value: summary.ready, accent: true })
    ] }),
    candidates.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: WorkspaceImportAction_module_css_classes_default.message, children: t("importEmpty") }) : /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)(import_jsx_runtime6.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: WorkspaceImportAction_module_css_classes_default.selectionToolbar, children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
          t("importSelected"),
          ": ",
          selectedIds.size,
          " / ",
          candidates.length
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", onClick: () => onSelectionChange(new Set(candidates.map((candidate) => candidate.id))), children: t("importSelectAll") }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", onClick: () => onSelectionChange(/* @__PURE__ */ new Set()), children: t("importClearSelection") })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("ul", { className: WorkspaceImportAction_module_css_classes_default.candidates, "aria-label": t("importCandidates"), children: candidates.map((candidate) => /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("label", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
          "input",
          {
            type: "checkbox",
            checked: selectedIds.has(candidate.id),
            onChange: (event) => select(candidate.id, event.currentTarget.checked)
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: WorkspaceImportAction_module_css_classes_default.candidateBody, children: [
          /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { className: WorkspaceImportAction_module_css_classes_default.candidateHeading, children: [
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: candidate.title }),
            /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: candidate.status === "recoverable" ? t("importStatusRecoverable") : t("importStatusReady") })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("code", { children: candidate.id }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { title: candidate.cwd, children: candidate.cwd }),
          /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("time", { dateTime: dateTimeValue(candidate.updatedAt), children: formatUpdatedAt(candidate.updatedAt) })
        ] })
      ] }) }, candidate.id)) })
    ] })
  ] });
}
function ProgressView({ progress, t }) {
  const maximum = Math.max(1, progress.total);
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: WorkspaceImportAction_module_css_classes_default.progress, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: WorkspaceImportAction_module_css_classes_default.progressCopy, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: t("importImporting") }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
        progress.completed,
        " / ",
        progress.total
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("progress", { value: progress.completed, max: maximum, "aria-label": t("importImporting") })
  ] });
}
function ResultView({ result, t }) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { role: "status", className: result.failed > 0 ? WorkspaceImportAction_module_css_classes_default.partial : WorkspaceImportAction_module_css_classes_default.success, children: result.failed > 0 ? t("importPartial") : t("importComplete") }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("dl", { className: WorkspaceImportAction_module_css_classes_default.metrics, children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Metric, { label: t("importImported"), value: result.imported, accent: true }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Metric, { label: t("importExisting"), value: result.existing }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Metric, { label: t("importFailures"), value: result.failed, danger: result.failed > 0 })
    ] }),
    result.failures.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("ul", { className: WorkspaceImportAction_module_css_classes_default.failures, "aria-label": t("importFailures"), children: result.failures.map((failure2) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("li", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("code", { children: failure2.thread }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: failure2.message })
    ] }, failure2.thread)) })
  ] });
}
function Metric({
  label,
  value,
  accent = false,
  danger = false
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: WorkspaceImportAction_module_css_classes_default.metric, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("dt", { children: label }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("dd", { className: danger ? WorkspaceImportAction_module_css_classes_default.dangerValue : accent ? WorkspaceImportAction_module_css_classes_default.accentValue : void 0, children: value })
  ] });
}
function dateTimeValue(value) {
  const date = workspaceImportUpdatedAtDate(value);
  return date?.toISOString();
}
function formatUpdatedAt(value) {
  const date = workspaceImportUpdatedAtDate(value);
  return date === null ? "-" : new Intl.DateTimeFormat(void 0, {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

// src/client/RelaySettingsStyles.tsx
var import_jsx_runtime7 = require("react/jsx-runtime");
var styles2 = `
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
`;
function RelaySettingsStyles() {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("style", { "data-roy-relay-settings-styles": "roy.40", children: styles2 });
}

// src/client/CodexRelayLogin.tsx
var import_react9 = require("react");

// src/client/CodexRelayLogin.module.css.classes.json
var CodexRelayLogin_module_css_classes_default = {
  account: "fsFOfq_account",
  accountActions: "fsFOfq_accountActions",
  accountActive: "fsFOfq_accountActive",
  accountHeader: "fsFOfq_accountHeader",
  accountSummary: "fsFOfq_accountSummary",
  code: "fsFOfq_code",
  confirmation: "fsFOfq_confirmation",
  confirmationTitle: "fsFOfq_confirmationTitle",
  content: "fsFOfq_content",
  danger: "fsFOfq_danger",
  error: "fsFOfq_error",
  errorRow: "fsFOfq_errorRow",
  hint: "fsFOfq_hint",
  link: "fsFOfq_link",
  notice: "fsFOfq_notice",
  primary: "fsFOfq_primary",
  secondary: "fsFOfq_secondary",
  section: "fsFOfq_section",
  statusDot: "fsFOfq_statusDot",
  title: "fsFOfq_title"
};

// src/client/AccountQuota.tsx
var import_jsx_runtime8 = require("react/jsx-runtime");
function AccountQuota({ quota, t }) {
  if (!quota) return null;
  if ("available" in quota) return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { role: "status", children: t("relayFastReadError") });
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "roy-relay-quota", "aria-label": t("authRefresh"), children: ["fiveHour", "weekly"].map((name) => {
    const window2 = quota[name];
    const label = t(name === "fiveHour" ? "relayFiveHour" : "relayWeekly");
    if (!window2) return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("p", { children: [
      label,
      ": \u2014"
    ] }, name);
    const reset = window2.resetsAt === void 0 ? null : new Date(window2.resetsAt * 1e3);
    return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "roy-relay-quota-window", children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "roy-relay-quota-label", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: label }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: t("relayRemaining", { percent: String(Math.round(window2.remainingPercent * 10) / 10) }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("progress", { "aria-label": label, max: 100, value: window2.remainingPercent }),
      reset && Number.isFinite(reset.getTime()) ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("small", { children: t("relayResets", { time: reset.toLocaleString() }) }) : null
    ] }, name);
  }) });
}

// account-quota-client.mjs
var record2 = (value) => value !== null && typeof value === "object" && !Array.isArray(value);
var invalid = () => {
  throw new Error("Invalid account quota response");
};
function parseAccountQuota(value, accountFence) {
  if (!record2(value) || !record2(value.snapshot) || value.snapshot.accountFence !== accountFence || !record2(value.quota)) return invalid();
  const input = value.quota;
  let quota;
  if (input.available === false) quota = { available: false };
  else {
    quota = {};
    for (const name of ["fiveHour", "weekly"]) {
      const window2 = input[name];
      if (window2 === void 0) continue;
      if (!record2(window2) || !Number.isFinite(window2.usedPercent) || window2.usedPercent < 0 || window2.usedPercent > 100 || !Number.isFinite(window2.remainingPercent) || Math.abs(window2.remainingPercent - (100 - window2.usedPercent)) > 1e-9) return invalid();
      quota[name] = { usedPercent: window2.usedPercent, remainingPercent: window2.remainingPercent };
      if (window2.resetsAt !== void 0) {
        if (!Number.isSafeInteger(window2.resetsAt) || window2.resetsAt < 0) return invalid();
        quota[name].resetsAt = window2.resetsAt;
      }
    }
    if (!Object.keys(quota).length) return invalid();
  }
  return { snapshot: value.snapshot, quota };
}
async function readAccountQuota({ accountFence, signal, fetcher = fetch, rpc }) {
  let value;
  if (rpc) {
    const result = await rpc.call("/relay-codex-account", "quota", { accountFence }, signal);
    signal.throwIfAborted();
    if (!record2(result) || result.ok !== true) return invalid();
    value = result.value;
  } else {
    const response = await fetcher("/api/relay/codex/account/quota", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      signal,
      headers: { accept: "application/json", "content-type": "application/json" },
      body: JSON.stringify({ accountFence })
    });
    if (!response.ok) return invalid();
    value = await response.json();
  }
  signal.throwIfAborted();
  return parseAccountQuota(value, accountFence);
}

// src/client/account-rpc.ts
var AccountFailure = class extends Error {
  constructor(key) {
    super(key);
    this.key = key;
  }
};
var CHANNEL = "/relay-codex-account";
function accountFailure(code, status) {
  if (status === 401) return new AccountFailure("authSessionExpired");
  if (code === "CODEX_AUTH_METHOD_DENIED") return new AccountFailure("authDenied");
  if (code === "CODEX_AUTH_API_KEY_ACTIVE") return new AccountFailure("authApiKeyActive");
  if (code === "CODEX_AUTH_WSL_REQUIRED") return new AccountFailure("authUnavailable");
  if (code === "CODEX_AUTH_UNAVAILABLE") return new AccountFailure("authNativeError");
  if (code === "CODEX_AUTH_BUSY") return new AccountFailure("authSwitchBusy");
  if (status === 403 || code === "CODEX_AUTH_FORBIDDEN") return new AccountFailure("authOwnerRequired");
  if (status === 404 || status === 503) return new AccountFailure("authServiceError");
  return new Error("Account request failed");
}
async function callAccountRpc(rpc, method, payload, signal) {
  let result;
  try {
    result = await rpc.call(CHANNEL, method, payload, signal);
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof Error) {
      for (const status of [401, 403]) {
        if (error.message === `transport failure for ${CHANNEL}/${method}: HTTP ${status}`) throw accountFailure(null, status);
      }
    }
    throw new AccountFailure("authServiceError");
  }
  signal?.throwIfAborted();
  if (!result || typeof result !== "object" || !("ok" in result) || typeof result.ok !== "boolean") {
    throw new AccountFailure("authStatusInvalid");
  }
  if (!result.ok) {
    const error = "error" in result ? result.error : null;
    throw accountFailure(error && typeof error === "object" && "code" in error ? error.code : void 0);
  }
  if (!("value" in result)) throw new AccountFailure("authStatusInvalid");
  return result.value;
}

// src/client/CodexRelayLogin.tsx
var import_jsx_runtime9 = require("react/jsx-runtime");
var ACCOUNT = "/api/relay/codex/account";
var POLL_MS = 2500;
function record3(value) {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function hasControlCharacters(value) {
  return /[\u0000-\u001f\u007f]/.test(value);
}
function safeAccountText(value, maximum) {
  if (value === void 0) return void 0;
  if (typeof value !== "string" || value.length > maximum || hasControlCharacters(value)) {
    throw new Error("Invalid Codex account response");
  }
  return value;
}
function safeUrl(value) {
  if (value.length > 2048 || hasControlCharacters(value)) return null;
  try {
    const url = new URL(value);
    if (url.username || url.password || url.hash || url.href !== value) return null;
    if (url.protocol === "https:" || url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return url.href;
  } catch {
  }
  return null;
}
function parseSnapshot(value) {
  if (!record3(value) || typeof value.available !== "boolean" || typeof value.signedIn !== "boolean" || !["idle", "pending", "signedIn", "failed", "canceled"].includes(String(value.state)) || !Array.isArray(value.allowedMethods) || !value.allowedMethods.every((method) => method === "browser" || method === "deviceCode")) {
    throw new Error("Invalid Codex account response");
  }
  const account = value.account;
  if (account !== null && (!record3(account) || account.type !== "apiKey" && account.type !== "chatgpt")) {
    throw new Error("Invalid Codex account response");
  }
  const pending = value.pending;
  if (pending !== null && (!record3(pending) || typeof pending.flowId !== "string" || !/^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(pending.flowId) || pending.method !== "browser" && pending.method !== "deviceCode" || (pending.method === "browser" ? typeof pending.authUrl !== "string" || pending.authUrl.length > 2048 : typeof pending.verificationUrl !== "string" || pending.verificationUrl.length > 2048 || typeof pending.userCode !== "string" || !/^[A-Za-z0-9-]{1,64}$/.test(pending.userCode)))) {
    throw new Error("Invalid Codex account response");
  }
  if (value.canRefresh !== void 0 && typeof value.canRefresh !== "boolean" || value.canLogout !== void 0 && typeof value.canLogout !== "boolean") {
    throw new Error("Invalid Codex account response");
  }
  const nativeSessionsValue = value.nativeSessions;
  if (nativeSessionsValue !== void 0 && (!record3(nativeSessionsValue) || typeof nativeSessionsValue.supported !== "boolean" || !Array.isArray(nativeSessionsValue.sessions) || nativeSessionsValue.sessions.length !== 0)) {
    throw new Error("Invalid Codex account response");
  }
  if (value.accountFence !== void 0 && (typeof value.accountFence !== "string" || !value.accountFence || value.accountFence.length > 128) || value.rateLimitsRevision !== void 0 && (!Number.isSafeInteger(value.rateLimitsRevision) || Number(value.rateLimitsRevision) < 0)) {
    throw new Error("Invalid Codex account response");
  }
  const quotaRevision = typeof value.quotaRevision === "number" ? value.quotaRevision : void 0;
  if (value.quotaRevision !== void 0 && (!Number.isSafeInteger(quotaRevision) || quotaRevision === void 0 || quotaRevision < 0)) {
    throw new Error("Invalid Codex account response");
  }
  const email = account?.type === "chatgpt" ? safeAccountText(account.email, 254) : void 0;
  const planType = account?.type === "chatgpt" ? safeAccountText(account.planType, 64) : void 0;
  const flowId = pending?.flowId;
  const browserAuthUrl = pending?.method === "browser" ? pending.authUrl : void 0;
  const deviceVerificationUrl = pending?.method === "deviceCode" ? pending.verificationUrl : void 0;
  const deviceUserCode = pending?.method === "deviceCode" ? pending.userCode : void 0;
  const sessionsSupported = nativeSessionsValue?.supported;
  return {
    available: value.available,
    signedIn: value.signedIn,
    account: account?.type === "apiKey" ? { type: "apiKey" } : account?.type === "chatgpt" ? { type: "chatgpt", ...email === void 0 ? {} : { email }, ...planType === void 0 ? {} : { planType } } : null,
    allowedMethods: value.allowedMethods,
    pending: pending === null ? null : pending.method === "browser" ? { method: "browser", flowId, authUrl: browserAuthUrl } : {
      method: "deviceCode",
      flowId,
      verificationUrl: deviceVerificationUrl,
      userCode: deviceUserCode
    },
    state: value.state,
    canRefresh: value.canRefresh === true,
    canLogout: value.canLogout === true,
    canLoginApiKey: value.canLoginApiKey === true,
    canDisconnectApiKey: value.canDisconnectApiKey === true,
    canRevealApiKey: value.canRevealApiKey === true,
    accountBusy: value.accountBusy === true,
    nativeSessions: nativeSessionsValue === void 0 ? null : { supported: sessionsSupported },
    ...quotaRevision === void 0 ? {} : { quotaRevision },
    ...value.accountFence === void 0 ? {} : { accountFence: value.accountFence },
    ...value.rateLimitsRevision === void 0 ? {} : { rateLimitsRevision: value.rateLimitsRevision }
  };
}
async function failure(response) {
  let code;
  try {
    const body = await response.json();
    code = record3(body) ? body.code : void 0;
  } catch {
  }
  throw accountFailure(code, response.status);
}
async function readSnapshot(fetcher, signal, rpc) {
  let value;
  if (rpc) value = await callAccountRpc(rpc, "status", {}, signal);
  else {
    const response = await fetcher(ACCOUNT, {
      method: "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal,
      headers: { accept: "application/json" }
    });
    if (!response.ok) return failure(response);
    value = await response.json();
  }
  try {
    return parseSnapshot(value);
  } catch {
    throw new AccountFailure("authStatusInvalid");
  }
}
async function postAction(fetcher, signal, path, body, rpc) {
  if (path === "apiKey" || path === "disconnectApiKey") {
    if (!rpc || !body) throw new AccountFailure("authServiceError");
    await callAccountRpc(rpc, path, body, signal);
    return;
  }
  if (rpc) {
    const method = path === `${ACCOUNT}/login` ? "start" : path === `${ACCOUNT}/login/cancel` ? "cancel" : path === `${ACCOUNT}/refresh` ? "refresh" : path === `${ACCOUNT}/logout` ? "logout" : null;
    if (!method) throw new Error("Invalid Codex account request");
    await callAccountRpc(rpc, method, body ?? {}, signal);
    return;
  }
  const response = await fetcher(path, {
    method: "POST",
    credentials: "same-origin",
    cache: "no-store",
    signal,
    headers: body === void 0 ? { accept: "application/json" } : { accept: "application/json", "content-type": "application/json" },
    ...body === void 0 ? {} : { body: JSON.stringify(body) }
  });
  if (!response.ok) return failure(response);
}
function errorKey(error, fallback) {
  return error instanceof AccountFailure ? error.key : fallback;
}
function RevealKey({ t, rpc, accountFence }) {
  const field = (0, import_react9.useRef)(null);
  const request = (0, import_react9.useRef)(null);
  const [phase, setPhase] = (0, import_react9.useState)("hidden");
  const hide = () => {
    request.current?.abort();
    request.current = null;
    if (field.current) field.current.value = "";
    setPhase("hidden");
  };
  (0, import_react9.useLayoutEffect)(() => {
    const node = field.current;
    const visibility = () => {
      if (document.hidden) hide();
    };
    window.addEventListener("blur", hide);
    window.addEventListener("pagehide", hide);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      request.current?.abort();
      request.current = null;
      if (node) node.value = "";
      window.removeEventListener("blur", hide);
      window.removeEventListener("pagehide", hide);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [accountFence, rpc]);
  const reveal = async () => {
    if (request.current || document.hidden) return;
    const controller = new AbortController();
    request.current = controller;
    setPhase("reading");
    const timer = setTimeout(hide, 3e4);
    controller.signal.addEventListener("abort", () => clearTimeout(timer), { once: true });
    try {
      const value = await callAccountRpc(rpc, "revealApiKey", { accountFence, confirm: true }, controller.signal);
      if (controller !== request.current) return;
      if (!record3(value) || Object.keys(value).length !== 1 || typeof value.apiKey !== "string" || !/^sk-[A-Za-z0-9_-]{20,500}$/.test(value.apiKey) || !field.current || document.hidden) throw new Error();
      field.current.value = value.apiKey;
      setPhase("shown");
    } catch {
      if (controller !== request.current) return;
      hide();
      setPhase("failed");
    }
  };
  const open = phase === "shown" || phase === "reading";
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "roy-reveal", onBlur: (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) hide();
  }, onKeyDown: (event) => {
    if (event.key === "Escape") hide();
  }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", className: CodexRelayLogin_module_css_classes_default.secondary, "aria-expanded": open, onClick: () => open ? hide() : void reveal(), children: t(open ? "authApiHide" : "authApiReveal") }),
    open && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, role: "status", children: t(phase === "reading" ? "authLoading" : "authApiRevealHint") }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
      "textarea",
      {
        hidden: phase !== "shown",
        ref: field,
        readOnly: true,
        rows: 4,
        autoComplete: "off",
        spellCheck: false,
        className: "roy-api-input",
        "aria-label": t("authApiLabel")
      }
    ),
    phase === "failed" && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.error, role: "alert", children: t("authApiRevealError") })
  ] });
}
function KeyControl({ t, connected, submit }) {
  const [open, setOpen] = (0, import_react9.useState)(false);
  const [invalid3, setInvalid] = (0, import_react9.useState)(false);
  const field = (0, import_react9.useRef)(null);
  (0, import_react9.useEffect)(() => {
    const input = field.current;
    const clear = () => {
      if (input) input.value = "";
    };
    const hide = () => {
      if (document.hidden) {
        clear();
        setOpen(false);
      }
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      clear();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [open]);
  if (!open) return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
    "button",
    {
      type: "button",
      className: connected ? CodexRelayLogin_module_css_classes_default.danger : CodexRelayLogin_module_css_classes_default.primary,
      onClick: () => {
        setInvalid(false);
        setOpen(true);
      },
      children: t(connected ? "authApiDisconnect" : "authApiOpen")
    }
  );
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: CodexRelayLogin_module_css_classes_default.confirmation, role: "group", "aria-label": t("authApiLabel"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, children: t(connected ? "authApiDisconnectHint" : "authApiBilling") }),
    !connected && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("label", { children: [
      t("authApiLabel"),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "input",
        {
          ref: field,
          className: "roy-api-input",
          type: "password",
          autoComplete: "off",
          autoCapitalize: "none",
          spellCheck: false,
          "aria-invalid": invalid3,
          onInput: () => setInvalid(false)
        }
      )
    ] }),
    invalid3 && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.error, role: "alert", children: t("authApiInvalid") }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: CodexRelayLogin_module_css_classes_default.accountActions, children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", className: CodexRelayLogin_module_css_classes_default.secondary, onClick: () => setOpen(false), children: t("cancel") }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { type: "button", className: connected ? CodexRelayLogin_module_css_classes_default.danger : CodexRelayLogin_module_css_classes_default.primary, onClick: () => {
        if (connected) {
          submit();
          return;
        }
        const input = field.current;
        if (!input) return;
        const value = input.value;
        input.value = "";
        if (!/^sk-[A-Za-z0-9_-]{20,500}$/.test(value)) {
          setInvalid(true);
          input.focus();
          return;
        }
        submit(value);
      }, children: t(connected ? "authApiConfirm" : "authApiConnect") })
    ] })
  ] });
}
function CodexRelayLogin({ enabled, keyPanel = false, writable = true, onLoginPendingChange, visibleFailure, onStatusRetry, t, fetchImpl, accountRpc }) {
  const [view, setView] = (0, import_react9.useState)({ snapshot: null, loading: false, working: false, operation: null, error: null, notice: null });
  const [logoutOpen, setLogoutOpen] = (0, import_react9.useState)(false);
  const [quotaView, setQuotaView] = (0, import_react9.useState)(null);
  const scopeRef = (0, import_react9.useRef)(null);
  const loginPending = enabled && (view.working || view.snapshot?.pending !== null && view.snapshot?.pending !== void 0);
  (0, import_react9.useEffect)(() => {
    onLoginPendingChange?.(loginPending);
  }, [onLoginPendingChange, loginPending]);
  (0, import_react9.useEffect)(() => () => {
    onLoginPendingChange?.(false);
  }, [onLoginPendingChange]);
  (0, import_react9.useEffect)(() => {
    setQuotaView(null);
    if (!enabled) {
      setView({ snapshot: null, loading: false, working: false, operation: null, error: null, notice: null });
      setLogoutOpen(false);
      return;
    }
    const scope = { disposed: false, controller: null, timer: null, working: false, snapshot: null, refresh: () => {
    } };
    scopeRef.current = scope;
    const fetcher = fetchImpl ?? fetch;
    const current = (controller) => !scope.disposed && scopeRef.current === scope && scope.controller === controller && !controller.signal.aborted;
    const clearTimer = () => {
      if (scope.timer !== null) clearTimeout(scope.timer);
      scope.timer = null;
    };
    const schedule = () => {
      clearTimer();
      if (scope.snapshot?.pending && !scope.working && !document.hidden && !scope.disposed) {
        scope.timer = setTimeout(() => {
          scope.timer = null;
          scope.refresh();
        }, POLL_MS);
      }
    };
    const read3 = (manual = false) => {
      if (scope.disposed || scope.working || scope.controller && !manual) return;
      scope.controller?.abort();
      clearTimer();
      const controller = new AbortController();
      scope.controller = controller;
      setView((previous) => ({
        ...previous,
        loading: !scope.snapshot || manual,
        error: null,
        ...manual ? { localRead: "pending", notice: null } : {}
      }));
      const failed = (error) => {
        if (!current(controller)) return;
        if (manual) scope.snapshot = null;
        setView((previous) => ({
          ...previous,
          loading: false,
          working: false,
          error: errorKey(error, "authReadError"),
          ...manual ? { snapshot: null, localRead: { ok: false, at: /* @__PURE__ */ new Date() } } : {}
        }));
      };
      const deadline = manual || !scope.snapshot ? setTimeout(() => {
        if (!current(controller)) return;
        failed(new AccountFailure("authReadTimeout"));
        controller.abort();
        scope.controller = null;
      }, 2e4) : void 0;
      controller.signal.addEventListener("abort", () => clearTimeout(deadline), { once: true });
      void readSnapshot(fetcher, controller.signal, accountRpc).then((snapshot2) => {
        if (!current(controller)) return;
        scope.snapshot = snapshot2;
        setView((previous) => ({
          ...previous,
          snapshot: snapshot2,
          loading: false,
          working: false,
          error: null,
          ...manual ? { localRead: { ok: snapshot2.available, at: /* @__PURE__ */ new Date() } } : {}
        }));
      }).catch(failed).finally(() => {
        clearTimeout(deadline);
        if (!current(controller)) return;
        scope.controller = null;
        schedule();
      });
    };
    const action = (path, body, fallback, operation, notice) => {
      if (scope.disposed || scope.working) return;
      scope.controller?.abort();
      clearTimer();
      const controller = new AbortController();
      scope.controller = controller;
      scope.working = true;
      onLoginPendingChange?.(true);
      setQuotaView(null);
      setView((previous) => ({ ...previous, loading: false, working: true, operation, error: null, notice: null, localRead: void 0 }));
      void postAction(fetcher, controller.signal, path, body, accountRpc).then(async () => {
        if (!current(controller)) return null;
        let snapshot2 = await readSnapshot(fetcher, controller.signal, accountRpc);
        let quota = null;
        if (operation === "refresh" && snapshot2.signedIn && snapshot2.accountFence && current(controller)) {
          const result = await readAccountQuota({ accountFence: snapshot2.accountFence, signal: controller.signal, fetcher, rpc: accountRpc });
          snapshot2 = parseSnapshot(result.snapshot);
          quota = result.quota;
        }
        return { snapshot: snapshot2, quota };
      }).then((result) => {
        if (!result || !current(controller)) return;
        const { snapshot: snapshot2, quota } = result;
        scope.snapshot = snapshot2;
        if (quota && snapshot2.accountFence) setQuotaView({ fence: snapshot2.accountFence, revision: snapshot2.rateLimitsRevision, quota });
        setView({
          snapshot: snapshot2,
          loading: false,
          working: false,
          operation: null,
          error: null,
          notice: quota && "available" in quota ? null : notice ?? null
        });
      }).catch((error) => {
        if (!current(controller)) return;
        setView((previous) => ({ ...previous, loading: false, working: false, operation: null, error: errorKey(error, fallback) }));
      }).finally(() => {
        if (!current(controller)) return;
        scope.controller = null;
        scope.working = false;
        schedule();
      });
    };
    scope.action = action;
    scope.refresh = (manual) => {
      if (!document.hidden || manual) read3(manual);
    };
    scope.refresh();
    const onVisibility = () => {
      if (document.hidden) clearTimer();
      else if (!scope.snapshot || scope.snapshot.pending) scope.refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      scope.disposed = true;
      clearTimer();
      scope.controller?.abort();
      scope.controller = null;
      if (scopeRef.current === scope) scopeRef.current = null;
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [enabled, fetchImpl, accountRpc]);
  const act = (path, body, fallback, operation, notice) => {
    const scope = scopeRef.current;
    if (!enabled || !scope || scope.disposed || scope.working) return;
    scope.action?.(path, body, fallback, operation, notice);
  };
  const snapshot = enabled ? view.snapshot : null;
  const pending = snapshot?.pending;
  const allowed = snapshot?.allowedMethods ?? [];
  const busy = view.working || view.loading;
  const retryStatus = () => {
    onStatusRetry?.();
    scopeRef.current?.refresh(true);
  };
  const chatgptAccount = snapshot?.account?.type === "chatgpt" ? snapshot.account : null;
  const signedIn = chatgptAccount !== null && snapshot?.signedIn === true;
  const nativeSessionsUnavailable = signedIn && snapshot?.nativeSessions?.supported === false;
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("section", { className: CodexRelayLogin_module_css_classes_default.section, "aria-label": t("authTitle"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("h3", { className: CodexRelayLogin_module_css_classes_default.title, children: t("authTitle") }),
    /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, children: t("authDescription") }),
    !enabled ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, role: "status", children: t("authUnavailable") }) : view.loading || !snapshot && !view.error ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, role: "status", children: t("authLoading") }) : !snapshot || snapshot.available === false ? view.localRead || view.error ? null : /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, role: "status", children: t("authUnavailable") }) : pending ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: CodexRelayLogin_module_css_classes_default.content, role: "status", children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { children: t(pending.method === "deviceCode" ? "authPendingDevice" : "authPendingBrowser") }),
      pending.method === "deviceCode" ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("p", { children: [
          t("authCode"),
          ": ",
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("code", { className: CodexRelayLogin_module_css_classes_default.code, children: pending.userCode })
        ] }),
        safeUrl(pending.verificationUrl) ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          "a",
          {
            className: CodexRelayLogin_module_css_classes_default.link,
            href: safeUrl(pending.verificationUrl),
            target: "_blank",
            rel: "noopener noreferrer",
            referrerPolicy: "no-referrer",
            children: t("authOpenVerification")
          }
        ) : /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { role: "alert", className: CodexRelayLogin_module_css_classes_default.error, children: t("authUnsafeUrl") })
      ] }) : safeUrl(pending.authUrl) ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "a",
        {
          className: CodexRelayLogin_module_css_classes_default.link,
          href: safeUrl(pending.authUrl),
          target: "_blank",
          rel: "noopener noreferrer",
          referrerPolicy: "no-referrer",
          children: t("authOpenBrowser")
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { role: "alert", className: CodexRelayLogin_module_css_classes_default.error, children: t("authUnsafeUrl") }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          className: CodexRelayLogin_module_css_classes_default.secondary,
          type: "button",
          disabled: busy,
          onClick: () => act(`${ACCOUNT}/login/cancel`, { flowId: pending.flowId }, "authCancelError", "cancel"),
          children: view.working ? t("authCanceling") : t("authCancel")
        }
      )
    ] }) : signedIn ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: CodexRelayLogin_module_css_classes_default.account, role: "status", children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: CodexRelayLogin_module_css_classes_default.accountHeader, children: [
        /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: CodexRelayLogin_module_css_classes_default.statusDot, "aria-hidden": "true" }),
        /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.accountSummary, children: t("authAccountSummary") }),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.accountActive, children: t("authAccountActive") })
        ] })
      ] }),
      chatgptAccount?.email ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("p", { children: [
        t("authEmail"),
        ": ",
        chatgptAccount.email
      ] }) : null,
      chatgptAccount?.planType ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("p", { children: [
        t("authPlan"),
        ": ",
        chatgptAccount.planType
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(AccountQuota, { t, quota: quotaView && quotaView.fence === snapshot.accountFence && quotaView.revision === snapshot.rateLimitsRevision ? quotaView.quota : null }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: CodexRelayLogin_module_css_classes_default.accountActions, children: [
        snapshot.canRefresh ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          "button",
          {
            className: CodexRelayLogin_module_css_classes_default.secondary,
            type: "button",
            disabled: busy,
            onClick: () => act(`${ACCOUNT}/refresh`, { refreshToken: true }, "authRefreshError", "refresh", "authQuotaRefreshed"),
            children: view.operation === "refresh" ? t("authRefreshing") : t("authRefresh")
          }
        ) : null,
        snapshot.canLogout ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
          "button",
          {
            className: CodexRelayLogin_module_css_classes_default.danger,
            type: "button",
            disabled: busy,
            "aria-expanded": logoutOpen,
            "aria-controls": "codex-relay-logout-confirmation",
            onClick: () => setLogoutOpen((open) => !open),
            children: view.operation === "logout" ? t("authSigningOut") : t("authSignOut")
          }
        ) : null
      ] }),
      snapshot.canLogout && logoutOpen ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
        "div",
        {
          id: "codex-relay-logout-confirmation",
          className: CodexRelayLogin_module_css_classes_default.confirmation,
          role: "group",
          "aria-label": t("authSignOutConfirm"),
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.confirmationTitle, children: t("authSignOutConfirm") }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, children: t("authSignOutDetail") }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { className: CodexRelayLogin_module_css_classes_default.secondary, type: "button", disabled: busy, onClick: () => setLogoutOpen(false), children: t("cancel") }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { className: CodexRelayLogin_module_css_classes_default.danger, type: "button", disabled: busy, onClick: () => {
              setLogoutOpen(false);
              act(`${ACCOUNT}/logout`, { confirm: true }, "authLogoutError", "logout");
            }, children: view.working ? t("authSigningOut") : t("authConfirmSignOut") })
          ]
        }
      ) : null,
      nativeSessionsUnavailable ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, children: t("authNativeSessionsUnavailable") }) : null
    ] }) : snapshot?.account?.type === "apiKey" ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, role: "status", children: t("authApiKeyActive") }) : snapshot ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: CodexRelayLogin_module_css_classes_default.content, children: [
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { role: "status", children: t(snapshot.state === "failed" ? "authFailed" : snapshot.state === "canceled" ? "authCanceled" : snapshot.accountBusy ? "authApiBusy" : snapshot.canLoginApiKey ? "authApiReady" : allowed.length ? "authSignedOut" : "authDenied") }),
      allowed.includes("deviceCode") ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          className: CodexRelayLogin_module_css_classes_default.primary,
          type: "button",
          disabled: busy,
          onClick: () => act(`${ACCOUNT}/login`, { method: "deviceCode" }, "authStartError", "login"),
          children: view.working ? t("authStarting") : t("authDeviceCode")
        }
      ) : null,
      allowed.includes("browser") ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          className: CodexRelayLogin_module_css_classes_default.secondary,
          type: "button",
          disabled: busy,
          onClick: () => act(`${ACCOUNT}/login`, { method: "browser" }, "authStartError", "login"),
          children: view.working ? t("authStarting") : t("authBrowser")
        }
      ) : null
    ] }) : null,
    enabled && !pending && accountRpc && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: CodexRelayLogin_module_css_classes_default.content, children: [
      keyPanel && !busy && !view.error && snapshot?.available && snapshot.accountFence && snapshot.account?.type === "apiKey" && snapshot.canRevealApiKey && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(RevealKey, { rpc: accountRpc, t, accountFence: snapshot.accountFence }, `reveal:${snapshot.accountFence}`),
      keyPanel && !busy && snapshot?.account?.type === "apiKey" && !snapshot.canRevealApiKey && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, children: t("authApiPrivate") }),
      keyPanel && snapshot?.accountBusy && snapshot.account?.type === "apiKey" && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.hint, children: t("authApiBusy") }),
      keyPanel && writable && !busy && !view.error && !snapshot?.accountBusy && snapshot?.available && snapshot.accountFence && (snapshot.account === null && snapshot.canLoginApiKey || snapshot.account?.type === "apiKey" && snapshot.canDisconnectApiKey) ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(KeyControl, { t, connected: snapshot.account?.type === "apiKey", submit: (apiKey) => {
        const accountFence = snapshot.accountFence;
        if (apiKey) act("apiKey", { accountFence, apiKey }, "authApiError", "login");
        else act("disconnectApiKey", { accountFence, confirm: true }, "authApiError", "logout");
      } }, snapshot.accountFence) : null,
      keyPanel && !view.error && !signedIn && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
        "button",
        {
          type: "button",
          className: CodexRelayLogin_module_css_classes_default.secondary,
          disabled: busy,
          onClick: retryStatus,
          children: t("authRetry")
        }
      )
    ] }),
    enabled && view.localRead && view.localRead !== "pending" && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
      "p",
      {
        "aria-live": "polite",
        role: view.localRead.ok ? void 0 : "alert",
        className: view.localRead.ok ? CodexRelayLogin_module_css_classes_default.notice : CodexRelayLogin_module_css_classes_default.error,
        "data-local-read": view.localRead.ok ? "success" : "failed",
        children: [
          t(view.localRead.ok ? "authReadSuccess" : view.error ?? "authReadFailed"),
          " ",
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("time", { dateTime: view.localRead.at.toISOString(), children: view.localRead.at.toLocaleString() })
        ]
      }
    ),
    view.notice && enabled ? /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: CodexRelayLogin_module_css_classes_default.notice, role: "status", children: t(view.notice) }) : null,
    view.error && enabled ? /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: CodexRelayLogin_module_css_classes_default.errorRow, role: view.localRead || view.error === visibleFailure ? void 0 : "alert", children: [
      !view.localRead && view.error !== visibleFailure && /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: CodexRelayLogin_module_css_classes_default.error, children: t(view.error) }),
      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("button", { className: CodexRelayLogin_module_css_classes_default.secondary, type: "button", disabled: busy, onClick: retryStatus, children: t("authRetry") })
    ] }) : null
  ] });
}

// src/client/CodexAccountProfiles.tsx
var import_react10 = require("react");

// src/client/CodexAccountProfiles.module.css.classes.json
var CodexAccountProfiles_module_css_classes_default = {
  actions: "exO8OG_actions",
  active: "exO8OG_active",
  confirmation: "exO8OG_confirmation",
  confirmationActions: "exO8OG_confirmationActions",
  confirmationTitle: "exO8OG_confirmationTitle",
  current: "exO8OG_current",
  danger: "exO8OG_danger",
  description: "exO8OG_description",
  empty: "exO8OG_empty",
  error: "exO8OG_error",
  field: "exO8OG_field",
  form: "exO8OG_form",
  formActions: "exO8OG_formActions",
  formTitle: "exO8OG_formTitle",
  grid: "exO8OG_grid",
  guidance: "exO8OG_guidance",
  heading: "exO8OG_heading",
  input: "exO8OG_input",
  label: "exO8OG_label",
  list: "exO8OG_list",
  primary: "exO8OG_primary",
  profile: "exO8OG_profile",
  profileHeading: "exO8OG_profileHeading",
  profileName: "exO8OG_profileName",
  profileValues: "exO8OG_profileValues",
  readOnly: "exO8OG_readOnly",
  saved: "exO8OG_saved",
  savedHeading: "exO8OG_savedHeading",
  secondary: "exO8OG_secondary",
  section: "exO8OG_section",
  sectionTitle: "exO8OG_sectionTitle",
  switchWarning: "exO8OG_switchWarning",
  title: "exO8OG_title",
  values: "exO8OG_values"
};

// src/client/CodexAccountProfiles.tsx
var import_jsx_runtime10 = require("react/jsx-runtime");
var controlCharacters = /[\u0000-\u001f\u007f]/;
var saveErrorKeys = {
  blocked: "accountProfilesSaveBlocked",
  invalid: "accountProfilesSaveInvalid",
  limit: "accountProfilesSaveLimit",
  "duplicate-name": "accountProfilesDuplicateName",
  "duplicate-location": "accountProfilesDuplicateLocation",
  "save-failed": "accountProfilesSaveFailed",
  disposed: "accountProfilesSaveDisposed"
};
function normalized(value) {
  return value.trim();
}
function validName(value) {
  const name = normalized(value);
  return name.length >= 1 && name.length <= 64 && !controlCharacters.test(value);
}
function validDistribution(value) {
  const distribution = normalized(value);
  return distribution.length > 0 && !controlCharacters.test(value) && !/[\\/]/.test(value) && !distribution.startsWith("-");
}
function validOptionalLinuxPath(value) {
  const path = normalized(value);
  return !controlCharacters.test(value) && !value.includes("\\") && (path === "" || path.startsWith("/") && !path.startsWith("//"));
}
function validRequiredLinuxPath(value) {
  return normalized(value).length > 0 && validOptionalLinuxPath(value);
}
function validationErrors(draft) {
  const errors = {};
  if (!validName(draft.name)) errors.name = "accountProfilesInvalidName";
  if (!validDistribution(draft.wslDistribution)) errors.wslDistribution = "accountProfilesInvalidDistribution";
  if (!validRequiredLinuxPath(draft.wslCodexHome)) errors.wslCodexHome = "accountProfilesInvalidHome";
  if (!validOptionalLinuxPath(draft.wslCodexExecutable)) errors.wslCodexExecutable = "accountProfilesInvalidExecutable";
  if (!validOptionalLinuxPath(draft.wslDefaultCwd)) errors.wslDefaultCwd = "accountProfilesInvalidDefaultCwd";
  return errors;
}
function currentDraft(current) {
  return { name: "", ...current };
}
function savedDraft(profile) {
  return { ...profile };
}
function profileForSave(draft) {
  return {
    ...draft.id === void 0 ? {} : { id: draft.id },
    name: normalized(draft.name),
    wslDistribution: normalized(draft.wslDistribution),
    wslCodexExecutable: normalized(draft.wslCodexExecutable),
    wslCodexHome: normalized(draft.wslCodexHome),
    wslDefaultCwd: normalized(draft.wslDefaultCwd)
  };
}
function CodexAccountProfiles({
  profiles,
  activeId,
  appliedId = activeId,
  current,
  disabled,
  writable,
  t,
  onSave,
  onActivate,
  onRemove,
  onDirtyChange
}) {
  const [draft, setDraft] = (0, import_react10.useState)(null);
  const [submitted, setSubmitted] = (0, import_react10.useState)(false);
  const [saving, setSaving] = (0, import_react10.useState)(false);
  const [saveError, setSaveError] = (0, import_react10.useState)(null);
  const saveRequest = (0, import_react10.useRef)(null);
  const [removingId, setRemovingId] = (0, import_react10.useState)(null);
  const blocked = disabled || !writable;
  const editingBlocked = blocked || saving;
  const errors = draft === null ? {} : validationErrors(draft);
  const baseline = draft?.id === void 0 ? currentDraft(current) : profiles.find((profile) => profile.id === draft.id);
  const draftDirty = draft !== null && (!baseline || Object.keys(draft).some((key) => draft[key] !== baseline[key]));
  (0, import_react10.useEffect)(() => {
    onDirtyChange?.(draftDirty);
  }, [onDirtyChange, draftDirty]);
  (0, import_react10.useEffect)(() => () => {
    onDirtyChange?.(false);
  }, [onDirtyChange]);
  (0, import_react10.useEffect)(() => () => {
    saveRequest.current = null;
  }, []);
  (0, import_react10.useEffect)(() => {
    if (draft?.id !== void 0 && !profiles.some((profile) => profile.id === draft.id)) {
      saveRequest.current = null;
      setSaving(false);
      setSaveError(null);
      setDraft(null);
      setSubmitted(false);
    }
    if (removingId !== null && !profiles.some((profile) => profile.id === removingId)) setRemovingId(null);
  }, [draft?.id, profiles, removingId]);
  const beginAdd = () => {
    if (blocked || saveRequest.current !== null) return;
    setDraft(currentDraft(current));
    setSubmitted(false);
    setSaveError(null);
    setRemovingId(null);
  };
  const beginEdit = (profile) => {
    if (blocked || saveRequest.current !== null) return;
    setDraft(savedDraft(profile));
    setSubmitted(false);
    setSaveError(null);
    setRemovingId(null);
  };
  const cancel = () => {
    saveRequest.current = null;
    setDraft(null);
    setSubmitted(false);
    setSaving(false);
    setSaveError(null);
  };
  const update = (field, value) => {
    if (blocked || saveRequest.current !== null) return;
    setSaveError(null);
    setDraft((previous) => previous === null ? previous : { ...previous, [field]: value });
  };
  const save = async () => {
    if (blocked || saveRequest.current !== null || draft === null) return;
    setSaveError(null);
    const invalid3 = validationErrors(draft);
    if (Object.keys(invalid3).length > 0) {
      setSubmitted(true);
      return;
    }
    const request = {};
    saveRequest.current = request;
    setSaving(true);
    let result;
    try {
      result = await onSave(profileForSave(draft), draft.id === activeId);
    } catch {
      result = { ok: false, error: "save-failed" };
    }
    if (saveRequest.current !== request) return;
    saveRequest.current = null;
    setSaving(false);
    if (result?.ok === true) {
      setDraft(null);
      setSubmitted(false);
    } else setSaveError(result?.error ?? "save-failed");
  };
  const input = (field, key, required = false) => {
    if (draft === null) return null;
    const error = submitted ? errors[field] : void 0;
    const id2 = `codex-account-profiles-${field}`;
    const errorId = `${id2}-error`;
    return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: CodexAccountProfiles_module_css_classes_default.field, children: [
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("label", { className: CodexAccountProfiles_module_css_classes_default.label, htmlFor: id2, children: t(key) }),
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
        "input",
        {
          id: id2,
          className: CodexAccountProfiles_module_css_classes_default.input,
          value: draft[field],
          disabled: editingBlocked,
          required,
          "aria-required": required || void 0,
          "aria-invalid": error ? true : void 0,
          "aria-describedby": error ? errorId : void 0,
          autoComplete: "off",
          onChange: (event) => update(field, event.target.value)
        }
      ),
      error ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { id: errorId, className: CodexAccountProfiles_module_css_classes_default.error, role: "alert", children: t(error) }) : null
    ] });
  };
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("section", { className: CodexAccountProfiles_module_css_classes_default.section, "aria-labelledby": "codex-account-profiles-title", children: [
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: CodexAccountProfiles_module_css_classes_default.heading, children: [
      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("h3", { id: "codex-account-profiles-title", className: CodexAccountProfiles_module_css_classes_default.title, children: t("accountProfilesTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: CodexAccountProfiles_module_css_classes_default.description, children: t("accountProfilesDescription") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: CodexAccountProfiles_module_css_classes_default.primary, disabled: editingBlocked, onClick: beginAdd, children: t("accountProfilesAdd") })
    ] }),
    !writable ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: CodexAccountProfiles_module_css_classes_default.readOnly, role: "status", children: t("accountProfilesReadOnly") }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("section", { className: CodexAccountProfiles_module_css_classes_default.current, "aria-labelledby": "codex-account-profiles-current-title", children: [
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("h4", { id: "codex-account-profiles-current-title", className: CodexAccountProfiles_module_css_classes_default.sectionTitle, children: t("accountProfilesCurrentTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: CodexAccountProfiles_module_css_classes_default.description, children: t("accountProfilesCurrentDescription") }),
      activeId ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
        "button",
        {
          type: "button",
          className: CodexAccountProfiles_module_css_classes_default.secondary,
          disabled: editingBlocked || draftDirty,
          onClick: () => onActivate(""),
          children: t("accountProfilesDefault")
        }
      ) : null,
      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("dl", { className: CodexAccountProfiles_module_css_classes_default.values, children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dt", { children: t("accountProfilesDistribution") }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dd", { children: current.wslDistribution || "\u2014" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dt", { children: t("accountProfilesExecutable") }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dd", { children: current.wslCodexExecutable || "\u2014" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dt", { children: t("accountProfilesHome") }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dd", { children: current.wslCodexHome || "\u2014" })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dt", { children: t("accountProfilesDefaultCwd") }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dd", { children: current.wslDefaultCwd || "\u2014" })
        ] })
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("section", { className: CodexAccountProfiles_module_css_classes_default.saved, "aria-labelledby": "codex-account-profiles-saved-title", children: [
      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: CodexAccountProfiles_module_css_classes_default.savedHeading, children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("h4", { id: "codex-account-profiles-saved-title", className: CodexAccountProfiles_module_css_classes_default.sectionTitle, children: t("accountProfilesSavedTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: CodexAccountProfiles_module_css_classes_default.switchWarning, children: t("accountProfilesSwitchWarning") })
      ] }),
      profiles.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: CodexAccountProfiles_module_css_classes_default.empty, role: "status", children: t("accountProfilesEmpty") }) : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("ul", { className: CodexAccountProfiles_module_css_classes_default.list, children: profiles.map((profile) => {
        const active = profile.id === activeId;
        const confirming = removingId === profile.id;
        const confirmationId = `codex-account-profiles-remove-${profile.id}`;
        return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("li", { className: CodexAccountProfiles_module_css_classes_default.profile, children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: CodexAccountProfiles_module_css_classes_default.profileHeading, children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: CodexAccountProfiles_module_css_classes_default.profileName, children: profile.name }),
            active ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: CodexAccountProfiles_module_css_classes_default.active, children: t(profile.id === appliedId ? "accountProfilesActive" : "accountProfilesSelected") }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("dl", { className: CodexAccountProfiles_module_css_classes_default.profileValues, children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dt", { children: t("accountProfilesDistribution") }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dd", { children: profile.wslDistribution })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dt", { children: t("accountProfilesHome") }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dd", { children: profile.wslCodexHome })
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: CodexAccountProfiles_module_css_classes_default.actions, children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "button",
              {
                type: "button",
                className: CodexAccountProfiles_module_css_classes_default.secondary,
                disabled: editingBlocked || active,
                onClick: () => onActivate(profile.id),
                children: t("accountProfilesUse")
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "button",
              {
                type: "button",
                className: CodexAccountProfiles_module_css_classes_default.secondary,
                disabled: editingBlocked,
                onClick: () => beginEdit(profile),
                children: t("accountProfilesEdit")
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(
              "button",
              {
                type: "button",
                className: CodexAccountProfiles_module_css_classes_default.danger,
                disabled: editingBlocked,
                "aria-expanded": confirming,
                "aria-controls": confirmationId,
                onClick: () => setRemovingId(confirming ? null : profile.id),
                children: t("accountProfilesRemove")
              }
            )
          ] }),
          confirming ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
            "div",
            {
              id: confirmationId,
              className: CodexAccountProfiles_module_css_classes_default.confirmation,
              role: "alertdialog",
              "aria-modal": "false",
              "aria-label": t("accountProfilesRemoveConfirm"),
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: CodexAccountProfiles_module_css_classes_default.confirmationTitle, children: t("accountProfilesRemoveConfirm") }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: CodexAccountProfiles_module_css_classes_default.description, children: t("accountProfilesRemoveDetail") }),
                /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: CodexAccountProfiles_module_css_classes_default.confirmationActions, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: CodexAccountProfiles_module_css_classes_default.secondary, disabled: editingBlocked, onClick: () => setRemovingId(null), children: t("accountProfilesCancel") }),
                  /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: CodexAccountProfiles_module_css_classes_default.danger, disabled: editingBlocked, onClick: () => {
                    setRemovingId(null);
                    onRemove(profile.id);
                  }, children: t("accountProfilesConfirmRemove") })
                ] })
              ]
            }
          ) : null
        ] }, profile.id);
      }) })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: CodexAccountProfiles_module_css_classes_default.guidance, children: t("accountProfilesGuidance") }),
    draft !== null ? /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("form", { noValidate: true, className: CodexAccountProfiles_module_css_classes_default.form, "aria-labelledby": "codex-account-profiles-form-title", "aria-busy": saving || void 0, onSubmit: (event) => {
      event.preventDefault();
      void save();
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("h4", { id: "codex-account-profiles-form-title", className: CodexAccountProfiles_module_css_classes_default.formTitle, children: draft.id === void 0 ? t("accountProfilesAddTitle") : t("accountProfilesEditTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: CodexAccountProfiles_module_css_classes_default.grid, children: [
        input("name", "accountProfilesName", true),
        input("wslDistribution", "accountProfilesDistribution", true),
        input("wslCodexHome", "accountProfilesHome", true),
        input("wslCodexExecutable", "accountProfilesExecutable"),
        input("wslDefaultCwd", "accountProfilesDefaultCwd")
      ] }),
      saveError !== null ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: CodexAccountProfiles_module_css_classes_default.error, role: "alert", children: t(saveErrorKeys[saveError]) }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: CodexAccountProfiles_module_css_classes_default.formActions, children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "button", className: CodexAccountProfiles_module_css_classes_default.secondary, onClick: cancel, children: t("accountProfilesCancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("button", { type: "submit", className: CodexAccountProfiles_module_css_classes_default.primary, disabled: editingBlocked, children: t(saving ? "runtimeSaving" : "accountProfilesSave") })
      ] })
    ] }) : null
  ] });
}

// src/client/network-proxy.ts
var DEFAULT_PROXY_URL = "http://127.0.0.1:7897";
var NETWORK_RPC_CHANNEL = "/relay-codex-network";
var PROXY_MODES = ["inherit", "direct", "proxy"];
var NETWORK_CLASSIFICATIONS = [
  "reachable",
  "upstream-authentication-required",
  "proxy-authentication-required",
  "dns-failure",
  "connection-refused",
  "timeout",
  "tls-failure",
  "connect-failure",
  "invalid"
];
function normalizeProxyUrl(value) {
  if (typeof value !== "string" || value.length > 2048) return null;
  const text3 = value.trim();
  if (!/^https?:\/\/[^/?#\\\s@]+\/?$/i.test(text3) || /[\x00-\x1f\x7f-\x9f]/.test(value)) return null;
  try {
    const url = new URL(text3);
    return ["http:", "https:"].includes(url.protocol) && url.hostname && !url.username && !url.password && url.pathname === "/" && !url.search && !url.hash && (!url.port || Number(url.port) >= 1 && Number(url.port) <= 65535) ? url.origin : null;
  } catch {
    return null;
  }
}
function isProxyMode(value) {
  return PROXY_MODES.includes(value);
}
function networkSelection(mode, url) {
  if (mode === void 0) mode = "inherit";
  if (!isProxyMode(mode)) return null;
  if (mode !== "proxy") return { mode };
  const origin = normalizeProxyUrl(url === void 0 ? DEFAULT_PROXY_URL : url);
  return origin ? { mode, url: origin } : null;
}
function sameNetwork(a, b) {
  return Boolean(a && b && a.mode === b.mode && a.url === b.url);
}
function transportReachable(result) {
  return result.reachable && (result.classification === "reachable" || result.classification === "upstream-authentication-required") && result.status !== 407;
}
var record4 = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
function decodeNetworkDTO(value, method) {
  if (!record4(value) || !record4(value.runtime) || typeof value.runtime.distribution !== "string" || !value.runtime.distribution.trim() || /[\/\\\x00-\x1f\x7f]/.test(value.runtime.distribution) || typeof value.runtime.changedAt !== "number" || !Number.isSafeInteger(value.runtime.changedAt) || value.runtime.changedAt < 0 || !Array.isArray(value.results) || (method === "probe" ? value.results.length !== 1 : value.results.length > 5) || typeof value.pending !== "boolean" || !record4(value.applied) || !isProxyMode(value.applied.mode)) return null;
  const applied = networkSelection(value.applied.mode, value.applied.url);
  if (!applied || (applied.mode === "proxy" ? applied.url !== value.applied.url : value.applied.url !== void 0)) return null;
  const results = [];
  const seen = /* @__PURE__ */ new Set();
  for (const item2 of value.results) {
    if (!record4(item2) || !isProxyMode(item2.mode) || typeof item2.reachable !== "boolean" || !NETWORK_CLASSIFICATIONS.includes(item2.classification) || item2.status !== void 0 && (typeof item2.status !== "number" || !Number.isInteger(item2.status) || item2.status < 100 || item2.status > 599)) return null;
    if (item2.mode === "proxy" ? normalizeProxyUrl(item2.proxyUrl) !== item2.proxyUrl || typeof item2.proxyUrl !== "string" : item2.proxyUrl !== null) return null;
    if (method === "detect" && item2.mode !== "proxy") return null;
    const classification = item2.classification;
    if (item2.reachable !== (classification === "reachable" || classification === "upstream-authentication-required") || classification === "upstream-authentication-required" && item2.status !== 401 && item2.status !== 403 || item2.status === 407 && classification !== "proxy-authentication-required" || classification === "proxy-authentication-required" && item2.status !== 407 || (item2.status === 401 || item2.status === 403) && classification !== "upstream-authentication-required") return null;
    const key = `${item2.mode}:${item2.proxyUrl}`;
    if (seen.has(key)) return null;
    seen.add(key);
    results.push({
      proxyUrl: item2.proxyUrl,
      mode: item2.mode,
      reachable: item2.reachable,
      classification,
      ...item2.status === void 0 ? {} : { status: item2.status }
    });
  }
  return { runtime: { distribution: value.runtime.distribution, changedAt: value.runtime.changedAt }, results, applied, pending: value.pending };
}

// src/client/NetworkProxyPanel.module.css.classes.json
var NetworkProxyPanel_module_css_classes_default = {
  section: "roy_network_section",
  summary: "roy_network_summary",
  actions: "roy_network_actions",
  secondary: "roy_network_secondary",
  results: "roy_network_results",
  result: "roy_network_result",
  resultText: "roy_network_resultText"
};

// src/client/NetworkProxyPanel.tsx
var import_jsx_runtime11 = require("react/jsx-runtime");
var modeKeys = { inherit: "networkModeInherit", direct: "networkModeDirect", proxy: "networkModeProxy" };
var resultKeys = {
  reachable: "networkReachable",
  "upstream-authentication-required": "networkUpstreamAuth",
  "proxy-authentication-required": "networkProxyAuth",
  "dns-failure": "networkDnsFailure",
  "connection-refused": "networkConnectionRefused",
  timeout: "networkTimeout",
  "tls-failure": "networkTlsFailure",
  "connect-failure": "networkConnectFailure",
  invalid: "networkInvalid"
};
function NetworkProxyPanel({ state, actions, t }) {
  const disabled = !state.enabled;
  const selection = (value) => value ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
    t(modeKeys[value.mode]),
    value.url ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
      " \xB7 ",
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("code", { children: value.url })
    ] }) : null
  ] }) : t("networkUnknown");
  const origin = normalizeProxyUrl(state.url);
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("section", { className: `${CodexCard_module_css_classes_default.legacySection} ${NetworkProxyPanel_module_css_classes_default.section}`, "aria-label": t("networkTitle"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("h3", { className: CodexCard_module_css_classes_default.sectionTitle, children: t("networkTitle") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("networkDescription") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("dl", { className: NetworkProxyPanel_module_css_classes_default.summary, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("dt", { children: t("networkApplied") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("dd", { children: selection(state.applied) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("dt", { children: t("networkSaved") }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("dd", { children: selection(state.saved) })
      ] })
    ] }),
    !state.pending && !sameNetwork(state.saved, state.applied) ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("networkAwaitingApply") }) : null,
    state.pending ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("networkRuntimePending") }) : null,
    !state.enabled && !state.saving && !state.pending ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("networkDisabled") }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: "relay-codex-network-mode", children: t("networkMode") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "select",
        {
          className: CodexCard_module_css_classes_default.select,
          id: "relay-codex-network-mode",
          value: state.mode,
          disabled,
          onChange: (event) => actions.editNetworkMode(event.target.value),
          children: PROXY_MODES.map((mode) => /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("option", { value: mode, children: t(modeKeys[mode]) }, mode))
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: "relay-codex-network-url", children: t("networkAddress") }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "input",
        {
          className: CodexCard_module_css_classes_default.input,
          id: "relay-codex-network-url",
          type: "text",
          spellCheck: false,
          autoComplete: "off",
          value: state.url,
          disabled,
          "aria-invalid": state.invalid,
          onChange: (event) => actions.editNetworkUrl(event.target.value)
        }
      )
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: state.invalid ? CodexCard_module_css_classes_default.error : CodexCard_module_css_classes_default.hint, role: state.invalid ? "alert" : void 0, children: t(state.invalid ? "networkInvalid" : "networkAddressHint") }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: NetworkProxyPanel_module_css_classes_default.actions, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          className: NetworkProxyPanel_module_css_classes_default.secondary,
          type: "button",
          disabled: disabled || state.invalid || Boolean(state.busy),
          onClick: actions.probeNetwork,
          children: t(state.busy === "probe" ? "networkTesting" : "networkTest")
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          className: NetworkProxyPanel_module_css_classes_default.secondary,
          type: "button",
          disabled: disabled || Boolean(state.busy),
          onClick: actions.detectNetwork,
          children: t(state.busy === "detect" ? "networkDetecting" : "networkDetect")
        }
      ),
      state.busy ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("button", { className: CodexCard_module_css_classes_default.reset, type: "button", onClick: actions.cancelNetwork, children: t("cancel") }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("networkDetectionHint") }),
    state.error ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: CodexCard_module_css_classes_default.error, role: "alert", children: t(state.error === "save" ? "networkSaveFailed" : state.error === "invalid-response" ? "networkInvalidResponse" : state.error === "request" ? "networkRequestFailed" : state.error) }) : null,
    state.results.length ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { className: NetworkProxyPanel_module_css_classes_default.results, "aria-label": t("networkResults"), children: state.results.map((result) => {
      const reachable = transportReachable(result);
      const selected = state.mode === "proxy" && result.proxyUrl === origin;
      return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { className: NetworkProxyPanel_module_css_classes_default.result, children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: NetworkProxyPanel_module_css_classes_default.resultText, children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("code", { children: result.proxyUrl ?? t(modeKeys[result.mode]) }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("p", { className: reachable ? CodexCard_module_css_classes_default.hint : CodexCard_module_css_classes_default.error, role: "status", children: [
            t(resultKeys[result.classification]),
            result.status ? /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
              " \xB7 ",
              t("networkHttpStatus", { status: result.status })
            ] }) : null
          ] })
        ] }),
        result.mode === "proxy" && result.proxyUrl ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
          "button",
          {
            className: CodexCard_module_css_classes_default.save,
            type: "button",
            disabled: disabled || Boolean(state.busy) || !reachable,
            onClick: () => actions.useNetworkProxy(result.proxyUrl),
            children: t(selected ? "networkSelectedProxy" : "networkUseProxy")
          }
        ) : null
      ] }, `${result.mode}:${result.proxyUrl}`);
    }) }) : null,
    state.mode === "proxy" ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("networkTestRequired") }) : null,
    state.dirty ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("networkUnsaved") }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: CodexCard_module_css_classes_default.footer, children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          className: CodexCard_module_css_classes_default.reset,
          type: "button",
          disabled: disabled || state.mode === "inherit",
          onClick: actions.restoreNetworkInheritance,
          children: t("networkRestoreInheritance")
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          className: CodexCard_module_css_classes_default.discard,
          type: "button",
          disabled: !state.dirty || state.saving,
          onClick: actions.discardNetwork,
          children: t("runtimeDiscard")
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        "button",
        {
          className: CodexCard_module_css_classes_default.save,
          type: "button",
          disabled: !state.canSave,
          onClick: actions.saveNetwork,
          children: t(state.saving ? "runtimeSaving" : "runtimeSave")
        }
      )
    ] })
  ] });
}

// src/client/CliVersionPanel.tsx
var import_react11 = require("react");

// src/client/cli-maintenance-client.ts
var CLI_MAINTENANCE_CHANNEL = "/relay-codex-maintenance";
var maintenanceMessages = Object.freeze({
  CODEX_MAINTENANCE_BUSY: "cliVersionBusyError",
  CODEX_MAINTENANCE_STALE: "cliVersionStaleError",
  CODEX_MAINTENANCE_CLEANUP: "cliVersionCleanupError",
  CODEX_MAINTENANCE_INSTALL: "cliVersionInstallError",
  CODEX_MAINTENANCE_VERIFY: "cliVersionVerifyError",
  CODEX_MAINTENANCE_REGISTRY: "cliVersionRegistryFailed",
  CODEX_MAINTENANCE_MANIFEST: "cliVersionManifestError",
  CODEX_MAINTENANCE_DOWNLOAD: "cliVersionDownloadError",
  CODEX_MAINTENANCE_INTEGRITY: "cliVersionIntegrityError",
  CODEX_MAINTENANCE_PACKAGE: "cliVersionPackageError",
  CODEX_MAINTENANCE_CONFLICT: "cliVersionConflictError",
  CODEX_MAINTENANCE_STORAGE: "cliVersionStorageError",
  CODEX_MAINTENANCE_TIMEOUT: "cliVersionTimeoutError",
  CODEX_MAINTENANCE_INTERNAL: "cliVersionInternalError",
  CODEX_MAINTENANCE_RESPONSE: "cliVersionResponseError",
  CODEX_MAINTENANCE_TRANSPORT: "cliVersionTransportError",
  CODEX_MAINTENANCE_ROUTE: "cliVersionRouteError",
  CODEX_MAINTENANCE_FORBIDDEN: "cliVersionForbiddenError",
  CODEX_MAINTENANCE_PROBE: "cliVersionProbeFailed",
  CODEX_MAINTENANCE_INPUT: "cliVersionInputError",
  CODEX_MAINTENANCE_CANCELLED: "cliVersionCancelledError",
  CODEX_MAINTENANCE_UNAVAILABLE: "cliVersionUnavailableError"
});
var version = (value) => typeof value === "string" && /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/.test(value);
var text2 = (value, max = 4096) => typeof value === "string" && value.length > 0 && value.length <= max && !/[\x00-\x1f\x7f]/.test(value);
var record5 = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
function decodeCliMaintenance(value) {
  if (!record5(value) || !record5(value.runtime) || !text2(value.runtime.distribution, 256) || !text2(value.runtime.executable) || !value.runtime.executable.startsWith("/") || !text2(value.runtime.fingerprint, 128) || !["ready", "unavailable", "unparseable"].includes(value.probe) || value.current !== null && !version(value.current) || value.latest !== null && !version(value.latest) || value.probe === "ready" !== (value.current !== null) || value.registry !== "https://registry.npmjs.org" || !["unchecked", "unknown", "update", "current", "newer", "registry-unavailable"].includes(value.comparison) || !record5(value.upgrade) || typeof value.upgrade.supported !== "boolean" || !["supported", "root", "manager", "permissions", "manual"].includes(value.upgrade.reason) || value.upgrade.reason === "supported" !== value.upgrade.supported || (value.upgrade.supported ? !text2(value.upgrade.prefix) || !value.upgrade.prefix.startsWith("/") : value.upgrade.prefix !== null)) throw Error("CODEX_MAINTENANCE_RESPONSE");
  const method = "method" in value.upgrade ? value.upgrade.method : value.upgrade.supported ? "npm" : null;
  if (method !== "npm" && method !== "standalone" && (method !== null || value.upgrade.supported)) throw Error("CODEX_MAINTENANCE_RESPONSE");
  if (["current", "update", "newer"].includes(value.comparison)) {
    if (!version(value.current) || !version(value.latest)) throw Error("CODEX_MAINTENANCE_RESPONSE");
    const left = value.current.split(".").map(Number), right = value.latest.split(".").map(Number);
    let compared = 0;
    for (let i = 0; i < 3; i++) if (left[i] !== right[i]) {
      compared = left[i] < right[i] ? -1 : 1;
      break;
    }
    if (compared !== (value.comparison === "update" ? -1 : value.comparison === "newer" ? 1 : 0)) throw Error("CODEX_MAINTENANCE_RESPONSE");
  }
  if (value.backgroundSupported !== void 0 && typeof value.backgroundSupported !== "boolean") throw Error("CODEX_MAINTENANCE_RESPONSE");
  if (value.upgraded !== void 0 && (value.upgraded !== true || value.comparison !== "current")) throw Error("CODEX_MAINTENANCE_RESPONSE");
  if (value.intent !== null && (!record5(value.intent) || !text2(value.intent.token, 128) || !/^[A-Za-z0-9_-]+$/.test(value.intent.token) || !version(value.intent.target) || value.intent.target !== value.latest || value.comparison !== "update" || !value.upgrade.supported || typeof value.intent.expiresAt !== "number" || !Number.isSafeInteger(value.intent.expiresAt))) throw Error("CODEX_MAINTENANCE_RESPONSE");
  return { ...value, upgrade: { ...value.upgrade, method } };
}
async function callMaintenance(rpc, method, payload, signal) {
  if (signal.aborted) throw Error("CODEX_MAINTENANCE_CANCELLED");
  let reply;
  try {
    reply = await rpc.call(CLI_MAINTENANCE_CHANNEL, method, payload, signal);
  } catch (cause) {
    if (signal.aborted) throw Error("CODEX_MAINTENANCE_CANCELLED");
    const message = cause instanceof Error ? cause.message : "";
    const status = /^transport failure for \/relay-codex-maintenance\/(?:read|check|upgrade|status): HTTP (\d{3})$/.exec(message)?.[1];
    if (status === "401" || status === "403") throw Error("CODEX_MAINTENANCE_FORBIDDEN");
    if (status === "404" || status === "405") throw Error("CODEX_MAINTENANCE_ROUTE");
    if (status === "408" || status === "504" || cause instanceof Error && cause.name === "TimeoutError") throw Error("CODEX_MAINTENANCE_TIMEOUT");
    if (cause instanceof SyntaxError || /^(connection: invalid |rpcId mismatch )/.test(message)) throw Error("CODEX_MAINTENANCE_RESPONSE");
    throw Error("CODEX_MAINTENANCE_TRANSPORT");
  }
  if (signal.aborted) throw Error("CODEX_MAINTENANCE_CANCELLED");
  if (!record5(reply)) throw Error("CODEX_MAINTENANCE_RESPONSE");
  if (reply.ok === false && record5(reply.error)) {
    const code = reply.error.code;
    throw Error(typeof code === "string" && Object.hasOwn(maintenanceMessages, code) ? code : "CODEX_MAINTENANCE_INTERNAL");
  }
  if (reply.ok !== true || !("value" in reply)) throw Error("CODEX_MAINTENANCE_RESPONSE");
  return reply.value;
}
function waitForPoll(signal) {
  return new Promise((resolve, reject) => {
    const cancel = () => {
      clearTimeout(timer);
      reject(Error("CODEX_MAINTENANCE_CANCELLED"));
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, 2e3);
    if (signal.aborted) cancel();
    else signal.addEventListener("abort", cancel, { once: true });
  });
}
async function requestCliMaintenance(rpc, method, payload, signal) {
  const result = await callMaintenance(rpc, method, payload, signal);
  if (!record5(result) || result.pending !== true) return decodeCliMaintenance(result);
  const jobId = result.jobId;
  if (method !== "upgrade" || !("background" in payload) || payload.background !== true || !text2(jobId, 128) || !/^[A-Za-z0-9_-]+$/.test(jobId)) throw Error("CODEX_MAINTENANCE_RESPONSE");
  const quit = new AbortController();
  const cancel = () => quit.abort();
  const timer = setTimeout(cancel, 50 * 60 * 1e3);
  signal.addEventListener("abort", cancel, { once: true });
  if (signal.aborted) cancel();
  let losses = 0;
  try {
    for (; ; ) {
      await waitForPoll(quit.signal);
      let status;
      try {
        status = await callMaintenance(rpc, "status", { jobId }, quit.signal);
        losses = 0;
      } catch (error) {
        if (error instanceof Error && error.message === "CODEX_MAINTENANCE_TRANSPORT" && ++losses <= 2) continue;
        throw error;
      }
      if (!record5(status) || status.pending !== true) return decodeCliMaintenance(status);
      if (status.jobId !== jobId) throw Error("CODEX_MAINTENANCE_RESPONSE");
    }
  } catch (error) {
    if (quit.signal.aborted && !signal.aborted) throw Error("CODEX_MAINTENANCE_TIMEOUT");
    throw error;
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", cancel);
  }
}

// src/client/CliVersionPanel.tsx
var import_jsx_runtime12 = require("react/jsx-runtime");
var styles3 = `
.roy-cli-version{border-top:1px solid var(--dsw-alias-border-l1);padding:16px 0 0;margin:16px 0 0;color:var(--dsw-alias-label-primary)}
.roy-cli-version h3{font-size:14px;margin:0 0 10px}.roy-cli-version p{font-size:12px;color:var(--dsw-alias-label-secondary);margin:8px 0;line-height:1.6}
.roy-cli-version dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:8px 12px;font-size:12px;margin:10px 0}.roy-cli-version dt{color:var(--dsw-alias-label-secondary)}.roy-cli-version dd{margin:0;overflow-wrap:anywhere}.roy-cli-version code{font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere}
.roy-cli-version button{font:inherit;font-size:12px;padding:7px 12px;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-1);cursor:pointer}.roy-cli-version button:disabled{opacity:.5;cursor:default}.roy-cli-version button:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}.roy-cli-version-actions{display:flex;gap:8px;flex-wrap:wrap;margin:10px 0}.roy-cli-confirm{border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:12px;background:var(--dsw-alias-bg-layer-2)}.roy-cli-version [role=alert]{color:var(--dsw-alias-state-error-primary)}
`;
function CliVersionPanel({ rpc, contextKey, enabled, writable, onUpgradeBusy, t }) {
  const [view, setView] = (0, import_react11.useState)({ data: null, busy: null, error: null, confirming: false });
  const scopeRef = (0, import_react11.useRef)(null);
  const confirmRef = (0, import_react11.useRef)(null);
  const checkRef = (0, import_react11.useRef)(null);
  (0, import_react11.useEffect)(() => {
    if (view.confirming) confirmRef.current?.focus();
  }, [view.confirming]);
  const busyCallback = (0, import_react11.useRef)(onUpgradeBusy);
  busyCallback.current = onUpgradeBusy;
  const run = (method, intent) => {
    const scope = scopeRef.current;
    if (!scope || scope.disposed || scope.busy || !enabled || method === "upgrade" && (!writable || !intent)) return;
    if (method === "upgrade" && intent.expiresAt <= Date.now()) {
      setView((previous) => ({ ...previous, data: previous.data ? { ...previous.data, intent: null } : null, confirming: false, error: "CODEX_MAINTENANCE_STALE" }));
      checkRef.current?.focus();
      return;
    }
    scope.busy = true;
    const abort = new AbortController();
    scope.abort = abort;
    if (method === "upgrade") busyCallback.current?.(true, scope);
    setView((previous) => ({ ...previous, data: method === "upgrade" && previous.data ? { ...previous.data, intent: null } : null, busy: method, error: null, confirming: false }));
    void Promise.resolve().then(() => {
      if (scope.disposed || abort.signal.aborted || scopeRef.current !== scope) return null;
      const payload = method === "upgrade" ? {
        intent: intent.token,
        confirmed: true,
        ...view.data?.backgroundSupported === true ? { background: true } : {}
      } : {};
      return requestCliMaintenance(rpc, method, payload, abort.signal);
    }).then((data2) => {
      if (!data2 || scope.disposed || abort.signal.aborted || scopeRef.current !== scope) return;
      if (method === "upgrade" && (!data2.upgraded || data2.current !== intent.target)) throw Error("CODEX_MAINTENANCE_VERIFY");
      setView({ data: data2, busy: null, error: null, confirming: false });
    }).catch((error) => {
      if (!scope.disposed && !abort.signal.aborted && scopeRef.current === scope) setView((previous) => ({
        ...previous,
        data: null,
        busy: null,
        error: typeof error?.message === "string" && Object.hasOwn(maintenanceMessages, error.message) ? error.message : "CODEX_MAINTENANCE_INTERNAL",
        confirming: false
      }));
    }).finally(() => {
      scope.busy = false;
      scope.abort = null;
      if (method === "upgrade") busyCallback.current?.(false, scope);
    });
  };
  (0, import_react11.useEffect)(() => {
    const scope = { disposed: false, busy: false, abort: null };
    scopeRef.current = scope;
    setView({ data: null, busy: null, error: null, confirming: false });
    if (enabled) run("read");
    return () => {
      scope.disposed = true;
      scope.abort?.abort();
      if (scopeRef.current === scope) scopeRef.current = null;
    };
  }, [contextKey, enabled, rpc]);
  const data = view.data;
  const cancel = () => {
    setView((previous) => ({ ...previous, data: previous.data ? { ...previous.data, intent: null } : null, confirming: false }));
    checkRef.current?.focus();
  };
  const standalone = data?.upgrade.method === "standalone";
  const status = data?.comparison === "update" ? data.upgrade.supported ? "cliVersionUpdateAvailable" : "cliVersionManualUpdate" : data?.comparison === "current" ? "cliVersionCurrent" : data?.comparison === "newer" ? "cliVersionNewer" : data?.comparison === "registry-unavailable" ? "cliVersionRegistryFailed" : data?.comparison === "unknown" ? "cliVersionCannotCompare" : "cliVersionUnchecked";
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("section", { className: "roy-cli-version", "aria-label": t("cliVersionTitle"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("style", { children: styles3 }),
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("h3", { children: t("cliVersionTitle") }),
    !enabled ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { role: "status", children: t("cliVersionConnectionRequired") }) : null,
    data ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(import_jsx_runtime12.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("dl", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dt", { children: t("cliVersionInstalled") }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dd", { children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("code", { children: data.current ?? t("cliVersionUnknown") }) }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dt", { children: t("cliVersionDistribution") }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dd", { children: data.runtime.distribution }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dt", { children: t("cliVersionExecutable") }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dd", { children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("code", { children: data.runtime.executable }) }),
        data.latest ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(import_jsx_runtime12.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dt", { children: t("cliVersionLatest") }),
          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dd", { children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("code", { children: data.latest }) })
        ] }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dt", { children: t("cliVersionMethod") }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dd", { children: t(standalone ? "cliVersionStandalone" : data.upgrade.method === "npm" ? "cliVersionNpm" : "cliVersionUnknown") }),
        data.upgrade.prefix ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(import_jsx_runtime12.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dt", { children: t(standalone ? "cliVersionStandaloneRoot" : "cliVersionPrefix") }),
          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("dd", { children: /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("code", { children: data.upgrade.prefix }) })
        ] }) : null
      ] }),
      view.busy !== "upgrade" ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { role: "status", children: t(status) }) : null,
      data.probe !== "ready" ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { children: t(data.probe === "unparseable" ? "cliVersionUnparseable" : "cliVersionProbeFailed") }) : null,
      !data.upgrade.supported ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { children: t(data.upgrade.reason === "root" ? "cliVersionManualRoot" : data.upgrade.reason === "permissions" ? "cliVersionManualPermissions" : "cliVersionManual") }) : null,
      data.upgraded ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { role: "status", children: t("cliVersionUpgraded") }) : null
    ] }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { children: t("cliVersionRegistryNotice") }),
    view.error ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("p", { role: "alert", children: [
      t(maintenanceMessages[view.error] ?? "cliVersionError"),
      " ",
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("code", { children: view.error })
    ] }) : null,
    view.busy ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { role: "status", children: t(view.busy === "upgrade" ? standalone ? "cliVersionUpgradingStandalone" : "cliVersionUpgrading" : "cliVersionChecking") }) : null,
    /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "roy-cli-version-actions", children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { ref: checkRef, type: "button", disabled: !enabled || Boolean(view.busy), onClick: () => run("check"), children: t("cliVersionCheck") }),
      view.error ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { type: "button", disabled: !enabled || Boolean(view.busy), onClick: () => run("read"), children: t("cliVersionReadAgain") }) : null,
      data?.intent && !view.confirming ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(import_jsx_runtime12.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { type: "button", disabled: !enabled || !writable || Boolean(view.busy), onClick: () => setView((previous) => ({ ...previous, confirming: true })), children: t("cliVersionUpgrade") }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { type: "button", disabled: Boolean(view.busy), onClick: cancel, children: t("cliVersionNotNow") })
      ] }) : null
    ] }),
    view.confirming && data?.intent ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { ref: confirmRef, tabIndex: -1, className: "roy-cli-confirm", role: "group", "aria-label": t("cliVersionConfirmTitle"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("strong", { children: t("cliVersionConfirmTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { children: t(standalone ? "cliVersionConfirmStandalone" : "cliVersionConfirm", { current: data.current, target: data.intent.target, distribution: data.runtime.distribution, prefix: data.upgrade.prefix }) }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("p", { children: [
        t("cliVersionExecutable"),
        ": ",
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("code", { children: data.runtime.executable })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { children: t("cliVersionNoRestart") }),
      /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { className: "roy-cli-version-actions", children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { type: "button", disabled: !enabled || !writable || Boolean(view.busy), onClick: () => run("upgrade", data.intent), children: t("cliVersionConfirmUpgrade", { target: data.intent.target }) }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("button", { type: "button", onClick: cancel, children: t("cliVersionNotNow") })
      ] })
    ] }) : null
  ] });
}

// src/client/CodexCard.tsx
var import_jsx_runtime13 = require("react/jsx-runtime");
var noImport = () => false;
var noSubscribe = () => () => {
};
function CodexCard(props) {
  const { t } = props;
  const state = props.useCodexCard((snapshot) => snapshot);
  const [tab, setTab] = (0, import_react12.useState)("account");
  const flow = props.workspaceImport;
  const importBusy = (0, import_react12.useSyncExternalStore)(flow?.subscribe ?? noSubscribe, flow?.isImportBusy ?? noImport, noImport);
  const tabsRef = (0, import_react12.useRef)(null);
  const [profileDirty, setProfileDirty] = (0, import_react12.useState)(false);
  const [setup, setSetup] = (0, import_react12.useState)(false);
  const [cliUpgrading, setCliUpgrading] = (0, import_react12.useState)(false);
  const [maintenanceStarted, setMaintenanceStarted] = (0, import_react12.useState)(false);
  const cliUpgradeOwners = (0, import_react12.useRef)(/* @__PURE__ */ new Set());
  const trackCliUpgrade = (busy, owner) => {
    flow?.setUpgradeBusy(busy, owner);
    if (busy) {
      setMaintenanceStarted(true);
      cliUpgradeOwners.current.add(owner);
    } else cliUpgradeOwners.current.delete(owner);
    setCliUpgrading(cliUpgradeOwners.current.size > 0);
  };
  (0, import_react12.useEffect)(() => {
    if (state.available) props.loadCli();
    return () => props.pauseRuntimeChecks();
  }, [state.available]);
  if (!state.available) return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { "data-roy-relay-settings": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(RelaySettingsStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t(state.settingsStatus === "loading" ? "runtimeSettingsLoading" : "runtimeSettingsUnavailable") })
  ] });
  const profileMode = state.activeProfile !== null;
  const activeProfileSettled = state.runtimeApplied && !state.profileActiveChanging;
  const disabled = !state.writable || state.saving || state.profilesSaving || state.cliSaving || state.network?.saving || state.loginPending || cliUpgrading || importBusy;
  const cliDisabled = disabled || state.modelsRefreshing || state.cliLoading || !profileMode && !state.wslSelected || !activeProfileSettled || state.dirty;
  const selectedModel = state.cli?.models.find((model) => model.id === state.cliValues.model);
  const api = state.cli?.apiCatalog;
  const apiFailure = state.modelsRefreshErrorCode === "CODEX_CLI_API_DENIED" ? "cliApiDenied" : state.modelsRefreshErrorCode === "CODEX_CLI_API_LIMIT" ? "cliApiLimit" : ["CODEX_CLI_API_PROFILE", "CODEX_CLI_MODELS_ACCOUNT_REQUIRED"].includes(state.modelsRefreshErrorCode ?? "") ? "cliApiProfile" : ["CODEX_CLI_API_NETWORK", "CODEX_CLI_API_PROXY"].includes(state.modelsRefreshErrorCode ?? "") ? "cliApiNetwork" : "cliApiFailed";
  const profileT = (key, params) => t(key, params);
  const fetchModelsButton = () => /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
    "button",
    {
      type: "button",
      className: CodexCard_module_css_classes_default.save,
      disabled: cliDisabled,
      title: t("cliFetchModelsHint"),
      "aria-label": t("cliFetchModelsHint"),
      onClick: props.refreshModels,
      children: t(state.modelsRefreshing ? "cliFetchingModels" : "cliFetchModels")
    }
  );
  const field = (key) => /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: `relay-codex-${key}`, children: t(key) }),
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
      "input",
      {
        id: `relay-codex-${key}`,
        className: CodexCard_module_css_classes_default.input,
        value: state[key],
        disabled: disabled || state.cliDirty,
        onChange: (event) => props.editWsl(key, event.target.value)
      }
    )
  ] }, key);
  const tabs = [
    { id: "account", label: t("studioAccount"), summary: state.loginPending ? t("studioSigningIn") : t("studioAccountSummary"), dirty: profileDirty },
    { id: "models", label: t("studioModels"), summary: state.cliLoading ? t("studioLoading") : state.cliValues.model || t("cliSettingsDefault"), dirty: state.cliDirty },
    { id: "network", label: t("studioNetwork"), summary: state.network?.applied ? t(state.network.applied.mode === "direct" ? "networkModeDirect" : state.network.applied.mode === "proxy" ? "networkModeProxy" : "networkModeInherit") : t("networkUnknown"), dirty: state.network?.dirty },
    { id: "connection", label: t("studioConnection"), summary: cliUpgrading ? t("cliVersionInProgress") : state.activeProfile?.name || state.wslDistribution || t("runtimeAuto"), dirty: state.dirty },
    { id: "import", label: t("studioImport"), summary: t(importBusy ? "importImporting" : "studioImportSummary"), dirty: false }
  ];
  const switchBlocked = disabled || profileDirty || state.profileMutationsDisabled;
  const choose = (id2) => {
    setSetup(false);
    props.activateProfile(id2);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.card, "data-roy-relay-settings": "", "data-ui-revision": "0.4.0", children: [
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(RelaySettingsStyles, {}),
    /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { className: "roy-relay-tabs", role: "tablist", "aria-label": t("runtimeTitle"), ref: tabsRef, onKeyDown: (event) => {
      const buttons = Array.from(tabsRef.current?.querySelectorAll('[role="tab"]') ?? []);
      const current = buttons.indexOf(event.target);
      if (current < 0) return;
      const next = event.key === "ArrowRight" ? (current + 1) % buttons.length : event.key === "ArrowLeft" ? (current + buttons.length - 1) % buttons.length : event.key === "Home" ? 0 : event.key === "End" ? buttons.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault();
      buttons[next].focus();
      setTab(tabs[next].id);
    }, children: tabs.map((item2) => /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
      "button",
      {
        type: "button",
        role: "tab",
        id: `roy-relay-tab-${item2.id}`,
        "aria-controls": `roy-relay-panel-${item2.id}`,
        "aria-selected": tab === item2.id,
        tabIndex: tab === item2.id ? 0 : -1,
        className: "roy-relay-tab",
        onClick: () => setTab(item2.id),
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("span", { className: "roy-relay-tab-title", children: [
            item2.label,
            item2.dirty ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: CodexCard_module_css_classes_default.badge, children: t("runtimeUnsaved") }) : null
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("span", { className: "roy-relay-tab-summary", title: item2.summary, children: item2.summary })
        ]
      },
      item2.id
    )) }),
    /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.body, children: [
      !state.writable ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.readOnly, children: t("runtimeReadOnly") }) : null,
      state.loginPending ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("accountProfilesLoginPending") }) : null,
      state.profileActiveChanging ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("authSwitching") }) : !activeProfileSettled && (profileMode || state.wslSelected) ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.badges, children: [
        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t(state.runtimeFailed ? "runtimeApplyFailed" : "runtimeAwaitingApply") }),
        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
          "button",
          {
            type: "button",
            className: CodexCard_module_css_classes_default.reset,
            disabled: state.runtimeChecking || state.saving || state.profilesSaving,
            onClick: props.checkRuntime,
            children: t("retry")
          }
        )
      ] }) : null,
      state.profileFailure ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("p", { className: CodexCard_module_css_classes_default.error, role: "alert", children: [
        state.profileFailure !== "runtimeSaveFailed" ? `${t("authSwitchNotSubmitted")} ` : null,
        t(state.profileFailure)
      ] }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "roy-relay-panel", role: "tabpanel", tabIndex: 0, id: "roy-relay-panel-account", "aria-labelledby": "roy-relay-tab-account", hidden: tab !== "account", children: [
        /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { role: "group", "aria-label": t("authMode"), className: "roy-modes", children: [
          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
            "button",
            {
              type: "button",
              "aria-pressed": !state.apiSelected,
              disabled: switchBlocked || !state.apiSelected,
              onClick: () => choose(state.subscriptionProfileId),
              children: t("authModeSubscription")
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
            "button",
            {
              type: "button",
              "aria-pressed": !!state.apiSelected,
              disabled: switchBlocked || !!state.apiSelected,
              onClick: () => state.apiProfileId ? choose(state.apiProfileId) : setSetup(!setup),
              children: t("authModeApi")
            }
          )
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("p", { className: CodexCard_module_css_classes_default.hint, children: [
          t("authModeHint"),
          " ",
          state.apiSelected && /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("strong", { children: [
            t("authTarget"),
            state.profiles.find((profile) => profile.id === state.subscriptionProfileId)?.name ?? t("authDefault")
          ] })
        ] }),
        setup && !state.apiProfileId && /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.advanced, role: "status", children: [
          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("h3", { className: CodexCard_module_css_classes_default.sectionTitle, children: t("authApiSetup") }),
          state.profiles.some((item2) => item2.wslCodexHome.endsWith("/.codex-relay-api")) ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { children: t("authChooseApi") }) : /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("authApiCreate") }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("code", { children: 'mkdir -m 700 -- "$HOME/.codex-relay-api" && realpath "$HOME/.codex-relay-api"' }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("authApiSelect") })
          ] })
        ] }),
        activeProfileSettled ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
          CodexRelayLogin,
          {
            accountRpc: props.accountRpc,
            visibleFailure: state.profileFailure,
            onStatusRetry: props.clearSwitchCheck,
            keyPanel: tab === "account" && state.apiSelected && state.appliedProfileId === state.activeProfileId && !profileDirty && !state.cliSaving && !state.modelsRefreshing && !state.profilesSaving,
            writable: state.writable,
            enabled: activeProfileSettled && (!profileMode ? state.wslSelected : Boolean(state.activeProfile)) && !state.dirty && !state.saving && !state.network?.saving && !state.profileActiveChanging && !cliUpgrading && !importBusy,
            onLoginPendingChange: props.setLoginPending,
            t
          },
          state.runtimeIdentity ?? state.activeProfileId
        ) : null,
        !activeProfileSettled && !state.profileActiveChanging ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("studioConnectionRequired") }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
          CodexAccountProfiles,
          {
            profiles: state.profiles,
            activeId: state.activeProfileId,
            appliedId: state.runtimeApplied ? state.appliedProfileId : "",
            current: {
              wslDistribution: state.wslDistribution,
              wslCodexExecutable: state.wslCodexExecutable,
              wslCodexHome: state.wslCodexHome,
              wslDefaultCwd: state.wslDefaultCwd
            },
            disabled: state.profileMutationsDisabled || cliUpgrading || importBusy,
            writable: state.writable,
            t: profileT,
            onSave: props.saveProfile,
            onActivate: props.activateProfile,
            onRemove: props.removeProfile,
            onDirtyChange: setProfileDirty
          }
        )
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "roy-relay-panel", role: "tabpanel", tabIndex: 0, id: "roy-relay-panel-models", "aria-labelledby": "roy-relay-tab-models", hidden: tab !== "models", children: [
        activeProfileSettled ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("section", { className: CodexCard_module_css_classes_default.cliSection, "aria-label": t("cliSettingsTitle"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("h3", { className: CodexCard_module_css_classes_default.sectionTitle, children: t("cliSettingsTitle") }),
          state.dirty ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("studioResolveConnectionDraft") }) : null,
          !state.cli ? fetchModelsButton() : null,
          state.cli?.apiProfile && state.modelsRefreshStatus !== "failed" && !state.modelsRefreshing ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: api ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
            t("cliApiOnline", { total: api.total, native: api.native, count: state.cli.models.length }),
            " ",
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("time", { dateTime: new Date(api.checkedAt).toISOString(), children: new Date(api.checkedAt).toLocaleString() }),
            !state.cli.models.length && /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
              " ",
              t("cliApiNoMatch")
            ] })
          ] }) : t("cliApiLocal") }) : null,
          state.modelsRefreshStatus === "failed" || !state.cli?.apiProfile && state.modelsRefreshStatus !== "idle" ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
            "p",
            {
              className: state.modelsRefreshStatus === "failed" ? CodexCard_module_css_classes_default.error : CodexCard_module_css_classes_default.hint,
              role: state.modelsRefreshStatus === "failed" ? "alert" : "status",
              children: [
                t(
                  state.modelsRefreshStatus === "failed" ? state.cli?.apiProfile || state.modelsRefreshErrorCode?.startsWith("CODEX_CLI_API_") ? apiFailure : "cliModelFetchFailed" : state.modelsRefreshSource === "native-cache" ? "cliModelCatalogCached" : state.modelsRefreshStatus === "empty" ? "cliModelCatalogEmpty" : state.modelsRefreshSource === "native-updated" ? "cliModelCatalogFresh" : "cliModelCatalogUpdated",
                  { count: state.cli?.models.length ?? 0 }
                ),
                state.modelsRefreshStatus === "failed" && state.modelsRefreshErrorCode ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
                  " ",
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("code", { children: state.modelsRefreshErrorCode })
                ] }) : null
              ]
            }
          ) : null,
          state.cli ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("p", { className: CodexCard_module_css_classes_default.hint, title: state.cli.runtime.executable ?? "", children: [
            t("cliSettingsDetected", {
              distribution: state.cli.runtime.distribution ?? "WSL",
              version: state.cli.runtime.version ?? "Codex CLI"
            }),
            state.cli.runtime.executable ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("code", { className: CodexCard_module_css_classes_default.resolvedPath, children: state.cli.runtime.executable }) : null
          ] }) : null,
          state.cliLoading ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("cliSettingsLoading") }) : null,
          state.cliFailed ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("p", { className: CodexCard_module_css_classes_default.error, role: "alert", children: [
            t("cliSettingsFailed"),
            state.cliRequestError?.code ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("code", { children: state.cliRequestError.code })
            ] }) : null
          ] }) : null,
          !state.cli && !state.cliLoading ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.badges, children: [
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("cliSettingsUnavailable") }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", className: CodexCard_module_css_classes_default.reset, disabled: state.saving, onClick: props.loadCli, children: t("retry") })
          ] }) : null,
          state.cli ? /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(import_jsx_runtime13.Fragment, { children: [
            /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.cliGrid, children: [
              /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
                /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: "relay-codex-cli-model", children: t("cliSettingsModel") }),
                /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
                  "select",
                  {
                    id: "relay-codex-cli-model",
                    className: CodexCard_module_css_classes_default.select,
                    value: state.cliValues.model,
                    disabled: cliDisabled,
                    onChange: (event) => props.editCli("model", event.target.value),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "", disabled: true, children: t("cliSettingsDefault") }),
                      !state.cli.models.some((model) => model.id === state.cliValues.model) && state.cliValues.model ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: state.cliValues.model, disabled: true, children: state.cliValues.model }) : null,
                      state.cli.models.map((model) => /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: model.id, children: model.name }, model.id))
                    ]
                  }
                )
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
                /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: "relay-codex-cli-effort", children: t("cliSettingsEffort") }),
                /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
                  "select",
                  {
                    id: "relay-codex-cli-effort",
                    className: CodexCard_module_css_classes_default.select,
                    value: state.cliValues.effort,
                    disabled: cliDisabled || !selectedModel,
                    onChange: (event) => props.editCli("effort", event.target.value),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "", children: t("cliSettingsDefault") }),
                      state.cliValues.effort && !selectedModel?.reasoningEfforts.includes(state.cliValues.effort) ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: state.cliValues.effort, disabled: true, children: state.cliValues.effort }) : null,
                      selectedModel?.reasoningEfforts.map((effort) => /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: effort, children: effort }, effort))
                    ]
                  }
                ),
                state.cli.apiProfile && selectedModel && state.cliValues.effort && !selectedModel.reasoningEfforts.includes(state.cliValues.effort) ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.error, role: "alert", children: t("cliApiEffortInvalid") }) : null
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
                /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: "relay-codex-cli-tier", children: t("cliSettingsTier") }),
                /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
                  "select",
                  {
                    id: "relay-codex-cli-tier",
                    className: CodexCard_module_css_classes_default.select,
                    value: state.cliValues.serviceTier,
                    disabled: cliDisabled || !selectedModel,
                    onChange: (event) => props.editCli("serviceTier", event.target.value),
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "", disabled: true, children: t("cliSettingsDefault") }),
                      state.cliValues.serviceTier && state.cliValues.serviceTier !== "default" && !selectedModel?.serviceTiers.some((tier) => tier.id === state.cliValues.serviceTier) ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: state.cliValues.serviceTier, disabled: true, children: state.cliValues.serviceTier }) : null,
                      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "default", children: t("cliSettingsStandard") }),
                      selectedModel?.serviceTiers.filter((tier) => tier.id === "priority").map((tier) => /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: tier.id, children: tier.name }, tier.id))
                    ]
                  }
                )
              ] })
            ] }),
            selectedModel && state.cliValues.effort && !selectedModel.reasoningEfforts.includes(state.cliValues.effort) ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { role: "status", className: CodexCard_module_css_classes_default.hint, children: t("cliEffortUnsupported") }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { "data-roy-model-picker-actions": "", className: CodexCard_module_css_classes_default.badges, style: { padding: "0 0 12px" }, children: fetchModelsButton() }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.contextBlock, children: [
              /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("h4", { className: CodexCard_module_css_classes_default.contextTitle, children: t("cliContextTitle") }),
              /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.contextGrid, children: [
                /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: "relay-codex-context-window", children: t("cliContextWindow") }),
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
                    "input",
                    {
                      id: "relay-codex-context-window",
                      className: CodexCard_module_css_classes_default.input,
                      type: "text",
                      inputMode: "numeric",
                      placeholder: t("cliContextInherited"),
                      value: state.contextValues.contextWindow,
                      "aria-invalid": state.contextInvalid,
                      disabled: cliDisabled,
                      onChange: (event) => props.editContext("contextWindow", event.target.value)
                    }
                  )
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: "relay-codex-auto-compact-limit", children: t("cliAutoCompactLimit") }),
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
                    "input",
                    {
                      id: "relay-codex-auto-compact-limit",
                      className: CodexCard_module_css_classes_default.input,
                      type: "text",
                      inputMode: "numeric",
                      placeholder: t("cliContextInherited"),
                      value: state.contextValues.autoCompactTokenLimit,
                      "aria-invalid": state.contextInvalid,
                      disabled: cliDisabled,
                      onChange: (event) => props.editContext("autoCompactTokenLimit", event.target.value)
                    }
                  )
                ] }),
                /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.field, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("label", { className: CodexCard_module_css_classes_default.label, htmlFor: "relay-codex-auto-compact-scope", children: t("cliAutoCompactScope") }),
                  /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)(
                    "select",
                    {
                      id: "relay-codex-auto-compact-scope",
                      className: CodexCard_module_css_classes_default.select,
                      value: state.contextValues.autoCompactScope,
                      disabled: cliDisabled,
                      onChange: (event) => props.editContext("autoCompactScope", event.target.value),
                      children: [
                        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "", children: t("cliContextInherited") }),
                        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "total", children: t("cliAutoCompactTotal") }),
                        /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("option", { value: "body_after_prefix", children: t("cliAutoCompactBodyAfterPrefix") })
                      ]
                    }
                  )
                ] })
              ] }),
              state.contextInvalid ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.error, role: "alert", children: t("cliContextInvalid") }) : null,
              /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("cliContextHint") })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("cliSettingsOverrideHint") }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.footer, children: [
              /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", className: CodexCard_module_css_classes_default.discard, disabled: !state.cliDirty || state.cliSaving, onClick: props.discardCli, children: t("runtimeDiscard") }),
              /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", className: CodexCard_module_css_classes_default.save, disabled: cliDisabled || !state.cliDirty || state.cliInvalid, onClick: props.saveCli, children: state.cliSaving ? t("runtimeSaving") : t("cliSettingsSave") })
            ] })
          ] }) : null
        ] }) : null,
        !activeProfileSettled && !state.profileActiveChanging ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("studioConnectionRequired") }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "roy-relay-panel", role: "tabpanel", tabIndex: 0, id: "roy-relay-panel-network", "aria-labelledby": "roy-relay-tab-network", hidden: tab !== "network", children: [
        state.network ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(NetworkProxyPanel, { state: importBusy || cliUpgrading ? { ...state.network, enabled: false, canSave: false } : state.network, actions: props, t: profileT }) : null,
        !state.network ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("networkUnknown") }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: "roy-relay-panel", role: "tabpanel", tabIndex: 0, id: "roy-relay-panel-connection", "aria-labelledby": "roy-relay-tab-connection", hidden: tab !== "connection", children: [
        /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("section", { className: CodexCard_module_css_classes_default.legacySection, "aria-label": t("wslConnectionTitle"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("h3", { className: CodexCard_module_css_classes_default.sectionTitle, children: t("wslConnectionTitle") }),
          state.cliDirty ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("studioResolveModelDraft") }) : null,
          !state.wslSelected ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("wslNotSelected") }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.grid, children: [
            field("wslDistribution"),
            field("wslCodexExecutable")
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("wslDiscoveryNote") }),
          /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("details", { className: CodexCard_module_css_classes_default.advanced, children: [
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("summary", { children: t("wslAdvanced") }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.grid, children: [
              field("wslCodexHome"),
              field("wslDefaultCwd")
            ] })
          ] }),
          state.invalid ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.error, role: "alert", children: t("runtimeWslInvalid") }) : null,
          /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, children: t("runtimeRestartHint") }),
          /* @__PURE__ */ (0, import_jsx_runtime13.jsxs)("div", { className: CodexCard_module_css_classes_default.footer, children: [
            state.overridden ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", className: CodexCard_module_css_classes_default.reset, disabled: disabled || state.cliDirty, onClick: props.reset, children: t("runtimeReset") }) : null,
            state.saveFailure ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.failed, role: "alert", children: t(state.saveFailure) }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", className: CodexCard_module_css_classes_default.discard, disabled: !state.dirty || disabled, onClick: props.discard, children: t("runtimeDiscard") }),
            /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("button", { type: "button", className: CodexCard_module_css_classes_default.save, disabled: !state.dirty || state.invalid || disabled || state.cliDirty, onClick: props.save, children: state.saving ? t("runtimeSaving") : t("runtimeSave") })
          ] })
        ] }),
        tab === "connection" || maintenanceStarted ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(
          CliVersionPanel,
          {
            rpc: props.accountRpc,
            contextKey: JSON.stringify([state.activeProfileId, state.activeProfile, state.runtimeIdentity, state.wslDistribution, state.wslCodexExecutable, state.wslCodexHome, state.wslDefaultCwd]),
            enabled: activeProfileSettled && !state.modelsRefreshing && !importBusy && !state.dirty && !state.saving && !state.profilesSaving && !state.profileActiveChanging && !state.loginPending && !state.cliSaving && !state.network?.saving,
            writable: state.writable,
            onUpgradeBusy: trackCliUpgrade,
            t: profileT
          }
        ) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("div", { className: "roy-relay-panel", role: "tabpanel", tabIndex: 0, id: "roy-relay-panel-import", "aria-labelledby": "roy-relay-tab-import", hidden: tab !== "import", children: tab === "import" && (flow ? /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(WorkspaceImportPanel, { controller: flow, t }) : /* @__PURE__ */ (0, import_jsx_runtime13.jsx)("p", { className: CodexCard_module_css_classes_default.hint, role: "status", children: t("importUnavailable") })) })
    ] })
  ] });
}

// src/client/CodexRelayControls.tsx
var import_react16 = require("react");

// src/client/connect/OpenAICodexFastModeToggle.tsx
var import_react13 = require("react");
var import_jsx_runtime14 = require("react/jsx-runtime");
var FAST_MODE_ACTIVE_COLOR = "#f97316";
function OpenAICodexFastModeToggle({
  enabled,
  pending,
  label,
  onToggle
}) {
  const [tooltipVisible, setTooltipVisible] = (0, import_react13.useState)(false);
  const tooltipId = (0, import_react13.useId)();
  return /* @__PURE__ */ (0, import_jsx_runtime14.jsxs)(
    "span",
    {
      onMouseEnter: () => {
        setTooltipVisible(true);
      },
      onMouseLeave: () => {
        setTooltipVisible(false);
      },
      onFocus: () => {
        setTooltipVisible(true);
      },
      onBlur: () => {
        setTooltipVisible(false);
      },
      style: {
        display: "inline-flex",
        position: "relative",
        width: 30,
        height: 30
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          "button",
          {
            type: "button",
            "data-relay-codex-fast-mode": enabled ? "on" : "off",
            "aria-label": label,
            "aria-describedby": tooltipVisible ? tooltipId : void 0,
            "aria-pressed": enabled,
            "aria-busy": pending,
            disabled: pending,
            onClick: () => {
              if (!pending) onToggle();
            },
            style: {
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 30,
              height: 30,
              padding: 0,
              border: 0,
              borderRadius: 8,
              background: "transparent",
              color: enabled ? FAST_MODE_ACTIVE_COLOR : "var(--dsw-alias-label-secondary)",
              cursor: pending ? "default" : "pointer",
              opacity: pending ? 0.6 : 1
            },
            children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)("svg", { width: "16", height: "16", viewBox: "0 0 24 24", "aria-hidden": "true", focusable: "false", children: /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
              "path",
              {
                "data-relay-codex-fast-mode-bolt": enabled ? "filled" : "outline",
                d: "M13.1 2.75 5.35 13.1h5.8l-.95 8.15 8.45-11.2h-5.9l.35-7.3Z",
                fill: enabled ? "currentColor" : "none",
                stroke: "currentColor",
                strokeWidth: "1.8",
                strokeLinejoin: "round"
              }
            ) })
          }
        ),
        tooltipVisible && /* @__PURE__ */ (0, import_jsx_runtime14.jsx)(
          "span",
          {
            id: tooltipId,
            role: "tooltip",
            style: {
              position: "absolute",
              left: "50%",
              bottom: "calc(100% + 8px)",
              zIndex: 1e3,
              transform: "translateX(-50%)",
              padding: "4px 8px",
              borderRadius: 6,
              background: "var(--dsw-specific-tip, #1f2329)",
              boxShadow: "var(--dsw-shadow-lv2)",
              color: "var(--dsw-alias-label-primary, #fff)",
              fontSize: 12,
              lineHeight: "18px",
              whiteSpace: "nowrap",
              pointerEvents: "none"
            },
            children: label
          }
        )
      ]
    }
  );
}

// src/client/connect/OpenAICodexQuotaIndicator.tsx
var import_react14 = require("react");
var import_jsx_runtime15 = require("react/jsx-runtime");
var QUOTA_PROGRESS_WIDTH_PX = 48;
var QUOTA_PROGRESS_TRACK_HEIGHT_PX = 6;
function quotaProgressColor(remainingPercent) {
  if (remainingPercent >= 60) {
    return { name: "green", value: "var(--dsw-alias-state-success-primary, #22c55e)" };
  }
  if (remainingPercent >= 40) {
    return { name: "yellow", value: "var(--dsw-alias-state-warn-primary, #eab308)" };
  }
  if (remainingPercent >= 20) {
    return { name: "orange", value: "#f97316" };
  }
  return { name: "red", value: "var(--dsw-alias-state-error-primary, #ef4444)" };
}
function validResetAt(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= 253402300799 && Number.isFinite(new Date(value * 1e3).getTime());
}
function formatResetAt(value) {
  if (!validResetAt(value)) return void 0;
  return new Intl.DateTimeFormat(void 0, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value * 1e3));
}
function validWindow(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const window2 = value;
  return (window2.kind === "weekly" || window2.kind === "fiveHour") && typeof window2.remainingPercent === "number" && Number.isFinite(window2.remainingPercent) && window2.remainingPercent >= 0 && window2.remainingPercent <= 100 && (window2.resetsAt === void 0 || validResetAt(window2.resetsAt));
}
function OpenAICodexQuotaIndicator({ quotas, labels }) {
  const [isHovered, setIsHovered] = (0, import_react14.useState)(false);
  const [isFocused, setIsFocused] = (0, import_react14.useState)(false);
  const tooltipId = (0, import_react14.useId)();
  const seen = /* @__PURE__ */ new Set();
  const visible = (Array.isArray(quotas) ? quotas : []).filter((quota) => validWindow(quota)).filter((quota) => {
    if (seen.has(quota.kind)) return false;
    seen.add(quota.kind);
    return true;
  }).map((quota) => {
    const shortLabel = labels[quota.kind];
    const percent = new Intl.NumberFormat(void 0, { maximumFractionDigits: 1 }).format(quota.remainingPercent);
    const reset = formatResetAt(quota.resetsAt);
    return {
      ...quota,
      shortLabel,
      summary: `${shortLabel}: ${labels.remaining(percent)}${reset === void 0 ? "" : ` \xB7 ${labels.resets(reset)}`}`
    };
  });
  if (visible.length === 0) return null;
  const summary = visible.map((quota) => quota.summary).join("; ");
  const tooltipVisible = isHovered || isFocused;
  return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
    "span",
    {
      role: "status",
      "data-relay-codex-quota": visible.map((quota) => quota.kind).join(","),
      "aria-label": summary,
      "aria-describedby": tooltipVisible ? tooltipId : void 0,
      tabIndex: 0,
      onMouseEnter: () => {
        setIsHovered(true);
      },
      onMouseLeave: () => {
        setIsHovered(false);
      },
      onFocus: () => {
        setIsFocused(true);
      },
      onBlur: () => {
        setIsFocused(false);
      },
      style: {
        display: "inline-flex",
        width: `${QUOTA_PROGRESS_WIDTH_PX + 22}px`,
        minHeight: "28px",
        position: "relative",
        alignItems: "center",
        justifyContent: "center",
        flexDirection: "column",
        gap: "3px"
      },
      children: [
        visible.map((quota) => {
          const progressColor = quotaProgressColor(quota.remainingPercent);
          return /* @__PURE__ */ (0, import_jsx_runtime15.jsxs)(
            "span",
            {
              "aria-hidden": "true",
              style: { display: "inline-flex", alignItems: "center", gap: 4 },
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime15.jsx)("span", { style: {
                  width: 18,
                  color: "var(--dsw-alias-label-tertiary)",
                  fontSize: 9,
                  lineHeight: "10px",
                  textAlign: "right"
                }, children: quota.shortLabel }),
                /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
                  "span",
                  {
                    "data-relay-codex-quota-track": quota.kind,
                    style: {
                      display: "block",
                      width: `${QUOTA_PROGRESS_WIDTH_PX}px`,
                      height: `${QUOTA_PROGRESS_TRACK_HEIGHT_PX}px`,
                      borderRadius: "999px",
                      backgroundColor: "var(--dsw-alias-border-l2)",
                      overflow: "hidden"
                    },
                    children: /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
                      "span",
                      {
                        "data-relay-codex-quota-progress": quota.kind,
                        "data-relay-codex-quota-color": progressColor.name,
                        style: {
                          display: "block",
                          width: `${quota.remainingPercent}%`,
                          height: "100%",
                          borderRadius: "inherit",
                          backgroundColor: progressColor.value
                        }
                      }
                    )
                  }
                )
              ]
            },
            quota.kind
          );
        }),
        tooltipVisible ? /* @__PURE__ */ (0, import_jsx_runtime15.jsx)(
          "span",
          {
            id: tooltipId,
            role: "tooltip",
            "data-relay-codex-quota-tooltip": visible.map((quota) => quota.kind).join(","),
            style: {
              position: "absolute",
              bottom: "calc(100% + 6px)",
              left: "50%",
              transform: "translateX(-50%)",
              zIndex: 1e3,
              whiteSpace: "nowrap",
              pointerEvents: "none",
              padding: "4px 8px",
              borderRadius: "6px",
              backgroundColor: "var(--dsw-specific-tip, #1f2329)",
              color: "var(--dsw-alias-label-primary, #ffffff)",
              boxShadow: "var(--dsw-shadow-lv2, 0 4px 12px rgb(0 0 0 / 12%))",
              fontSize: "12px",
              lineHeight: "18px"
            },
            children: summary
          }
        ) : null
      ]
    }
  );
}

// src/client/shared-telemetry.mjs
function createSharedTelemetryReads(fetchImpl = (...args) => fetch(...args)) {
  const pending = /* @__PURE__ */ new Map();
  return function read3(url, options = {}) {
    let entry = pending.get(url);
    if (!entry) {
      const controller = new AbortController();
      entry = { controller, users: 0, promise: null };
      entry.promise = fetchImpl(url, { ...options, signal: controller.signal }).then(async (response) => ({ ok: response.ok, body: response.ok ? await response.json() : null })).finally(() => {
        if (pending.get(url) === entry) pending.delete(url);
      });
      pending.set(url, entry);
    }
    entry.users++;
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (callback, value) => {
        if (settled) return;
        settled = true;
        options.signal?.removeEventListener("abort", abort);
        entry.users--;
        callback(value);
      };
      const abort = () => {
        finish(reject, new Error("Telemetry read aborted"));
        if (entry.users === 0) {
          if (pending.get(url) === entry) pending.delete(url);
          entry.controller.abort();
        }
      };
      if (options.signal?.aborted) {
        abort();
        return;
      }
      options.signal?.addEventListener("abort", abort, { once: true });
      entry.promise.then((v) => finish(resolve, v), (e) => finish(reject, e));
    });
  };
}

// src/client/token-usage-presence.mjs
function tokenUsageFingerprint(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const keys = ["uncachedInputTokens", "inputTokens", "outputTokens", "cacheReadTokens", "cacheWriteTokens", "totalTokens"];
  const values = keys.map((key) => value[key]);
  if (values.some((value2) => value2 !== void 0 && (typeof value2 !== "number" || !Number.isSafeInteger(value2) || value2 < 0))) return null;
  const buckets = values.map((value2) => value2 ?? 0);
  return buckets.some((value2) => value2 > 0) ? buckets.join(":") : null;
}

// src/client/DshCodexContextMeter.tsx
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// src/client/RelayAnchoredDialog.tsx
var import_react15 = require("react");
var import_react_dom = require("react-dom");
var import_jsx_runtime16 = require("react/jsx-runtime");
var panelPositionCss = `
div[data-roy-relay-anchored-dialog] {
  position: fixed;
  inset: auto 12px 12px;
  margin: 0 auto;
  width: max-content;
  height: fit-content;
  max-height: calc(100vh - 24px);
  max-height: calc(100dvh - 24px);
  overflow: auto;
}
@supports (position-anchor: --roy-relay-anchor) and (bottom: anchor(top)) and (position-try-fallbacks: --roy-relay-dialog-window) {
  div[data-roy-relay-anchored-dialog] {
    position-area: none;
    inset: 12px 12px max(12px, calc(anchor(top) + 8px)) max(12px, anchor(left));
    margin: 0;
    place-self: end start;
    position-try-fallbacks: --roy-relay-dialog-window, --roy-relay-dialog-below,
      --roy-relay-dialog-wide-below, --roy-relay-dialog-viewport;
  }
  @position-try --roy-relay-dialog-window {
    left: 12px;
    justify-self: safe end;
  }
  @position-try --roy-relay-dialog-below {
    top: max(12px, calc(anchor(bottom) + 8px));
    bottom: 12px;
    align-self: start;
  }
  @position-try --roy-relay-dialog-wide-below {
    top: max(12px, calc(anchor(bottom) + 8px));
    bottom: 12px;
    left: 12px;
    place-self: start safe end;
  }
  @position-try --roy-relay-dialog-viewport {
    inset: 12px;
    place-self: safe start safe end;
  }
}
`;
function useRelayAnchoredDialog(enabled = true) {
  const [requestedOpen, setOpen] = (0, import_react15.useState)(false);
  const anchorRef = (0, import_react15.useRef)(null);
  const triggerRef = (0, import_react15.useRef)(null);
  const panelRef = (0, import_react15.useRef)(null);
  const panelId = (0, import_react15.useId)();
  const anchorName = `--roy-relay-${panelId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const open = enabled && requestedOpen;
  (0, import_react15.useEffect)(() => {
    if (!enabled && requestedOpen) setOpen(false);
  }, [enabled, requestedOpen]);
  (0, import_react15.useEffect)(() => {
    const panel = panelRef.current;
    if (!open || !panel) return;
    const owner = panel.ownerDocument;
    const onOutside = (event) => {
      const path = event.composedPath();
      const anchor = anchorRef.current;
      if (anchor && path.includes(anchor) || path.includes(panel)) return;
      setOpen(false);
    };
    const onKeyDown = (event) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus({ preventScroll: true });
    };
    owner.addEventListener("pointerdown", onOutside, true);
    owner.addEventListener("keydown", onKeyDown);
    panel.focus({ preventScroll: true });
    return () => {
      owner.removeEventListener("pointerdown", onOutside, true);
      owner.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);
  return {
    open,
    anchorProps: { ref: anchorRef, style: { anchorName } },
    triggerProps: {
      ref: triggerRef,
      "aria-haspopup": "dialog",
      "aria-expanded": open,
      "aria-controls": open ? panelId : void 0,
      onClick: () => setOpen((value) => !value)
    },
    panelProps: { ref: panelRef, id: panelId, style: { positionAnchor: anchorName } }
  };
}
function RelayAnchoredPanel({ dialog, label, className, children }) {
  return (0, import_react_dom.createPortal)(/* @__PURE__ */ (0, import_jsx_runtime16.jsxs)(import_jsx_runtime16.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)("style", { "data-roy-relay-anchored-dialog-style": "", children: panelPositionCss }),
    /* @__PURE__ */ (0, import_jsx_runtime16.jsx)(
      "div",
      {
        ...dialog.panelProps,
        "data-roy-relay-anchored-dialog": "",
        className,
        role: "dialog",
        "aria-label": label,
        tabIndex: -1,
        children
      }
    )
  ] }), document.body);
}

// src/client/DshCodexContextMeter.module.css
var DshCodexContextMeter_default = { "bar": "JOjdMa_bar", "figures": "JOjdMa_figures", "fill": "JOjdMa_fill", "header": "JOjdMa_header", "headline": "JOjdMa_headline", "panel": "JOjdMa_panel", "percent": "JOjdMa_percent", "root": "JOjdMa_root", "sample": "JOjdMa_sample", "segment": "JOjdMa_segment", "track": "JOjdMa_track", "trigger": "JOjdMa_trigger", "unknown": "JOjdMa_unknown" };

// src/client/DshCodexContextMeter.tsx
var import_jsx_runtime17 = require("react/jsx-runtime");
var RADIUS = 5.5;
var CIRCUMFERENCE = 2 * Math.PI * RADIUS;
function formatTokens(value) {
  const scaled = (candidate) => String(candidate >= 100 ? Math.round(candidate) : Math.round(candidate * 10) / 10);
  if (value < 1e3) return String(value);
  if (value < 1e6) return `${scaled(value / 1e3)}K`;
  return `${scaled(value / 1e6)}M`;
}
function DshCodexContextMeter({ context, label }) {
  const unmeasured = context.measured === false;
  const estimated = context.kind === "estimated";
  const valid = unmeasured ? context.usedTokens === 0 && context.contextWindow === null && context.percent === 0 : Number.isSafeInteger(context.usedTokens) && context.usedTokens >= 0 && Number.isSafeInteger(context.contextWindow) && context.contextWindow > 0 && Number.isFinite(context.percent) && (!estimated || context.source === "codex-compaction-recompute" && context.percent === Math.min(100, Math.max(0, Math.round(context.usedTokens / context.contextWindow * 100))));
  const dialog = useRelayAnchoredDialog(valid);
  const percent = unmeasured ? 0 : Math.min(100, Math.max(0, context.percent));
  const uncertain = unmeasured && context.state !== "unused";
  if (!valid) return null;
  const reading = uncertain ? "?" : `${estimated ? "~" : ""}${Math.round(percent)}%`;
  const summary = unmeasured ? label(context.state === "pending" ? "relayContextPending" : context.state === "unavailable" ? "relayContextUnavailable" : context.state === "unused" ? "relayContextUnmeasured" : "relayContextChecking") : label(estimated ? "relayContextEstimatedUsed" : "relayContextUsed", { percent: Math.round(percent) });
  const headerSummary = uncertain ? label("relayContextPanel") : summary;
  const readingIndex = headerSummary.indexOf(reading);
  const headBefore = readingIndex < 0 ? headerSummary : headerSummary.slice(0, readingIndex).trim();
  const headAfter = readingIndex < 0 ? "" : headerSummary.slice(readingIndex + reading.length).trim();
  const detail = unmeasured ? uncertain ? summary : label("relayContextUnmeasuredDetail") : label(estimated ? "relayContextEstimatedDetail" : "relayContextDetail", {
    used: context.usedTokens.toLocaleString(),
    window: context.contextWindow.toLocaleString(),
    percent: Math.round(percent)
  });
  const sampleCaveat = unmeasured ? "" : label(estimated ? "relayContextEstimatedSampleDetail" : "relayContextLastSampleDetail");
  const figures = unmeasured ? `~${uncertain ? label("relayContextUnknownWindow") : "0"} / ${label("relayContextUnknownWindow")}` : `~${formatTokens(context.usedTokens)} / ${formatTokens(context.contextWindow)}`;
  return /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("span", { ...dialog.anchorProps, className: DshCodexContextMeter_default.root, children: [
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(LegacyStyles, { name: "DshCodexContextMeter" }),
    /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
      import_dsh_client_ui_primitives2.Tooltip,
      {
        label: sampleCaveat ? `${detail} \u2014 ${sampleCaveat}` : detail,
        side: "top",
        delayMs: 200,
        disabled: dialog.open,
        portal: true,
        children: /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
          "button",
          {
            ...dialog.triggerProps,
            type: "button",
            className: DshCodexContextMeter_default.trigger,
            "aria-label": summary,
            "aria-description": sampleCaveat || detail,
            children: /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("svg", { viewBox: "0 0 14 14", width: "14", height: "14", "aria-hidden": "true", children: [
              /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("circle", { className: DshCodexContextMeter_default.track, cx: "7", cy: "7", r: RADIUS }),
              /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
                "circle",
                {
                  className: DshCodexContextMeter_default.fill,
                  cx: "7",
                  cy: "7",
                  r: RADIUS,
                  strokeDasharray: `${CIRCUMFERENCE * percent / 100} ${CIRCUMFERENCE}`,
                  transform: "rotate(-90 7 7)"
                }
              ),
              uncertain && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("text", { x: "7", y: "10", textAnchor: "middle", className: DshCodexContextMeter_default.unknown, children: "?" })
            ] })
          }
        )
      }
    ),
    dialog.open && /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)(RelayAnchoredPanel, { dialog, label: label("relayContextPanel"), className: DshCodexContextMeter_default.panel, children: [
      /* @__PURE__ */ (0, import_jsx_runtime17.jsxs)("div", { className: DshCodexContextMeter_default.header, children: [
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: DshCodexContextMeter_default.headline, children: headBefore }),
        readingIndex >= 0 || unmeasured ? /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: DshCodexContextMeter_default.percent, children: reading }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: DshCodexContextMeter_default.headline, children: headAfter }),
        /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("span", { className: DshCodexContextMeter_default.figures, children: figures })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        "div",
        {
          className: DshCodexContextMeter_default.bar,
          role: "progressbar",
          "aria-label": summary,
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": uncertain ? void 0 : Math.round(percent),
          "aria-valuetext": uncertain || estimated ? summary : void 0,
          children: percent > 0 && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)("div", { className: DshCodexContextMeter_default.segment, style: { width: `${percent}%` } })
        }
      ),
      (unmeasured || estimated) && /* @__PURE__ */ (0, import_jsx_runtime17.jsx)(
        "div",
        {
          className: DshCodexContextMeter_default.sample,
          title: sampleCaveat || void 0,
          "aria-description": sampleCaveat || void 0,
          children: unmeasured ? detail : label("relayContextEstimated")
        }
      )
    ] })
  ] });
}

// src/client/CodexRelayControls.module.css
var CodexRelayControls_default = { "controls": "TXiJUq_controls", "error": "TXiJUq_error" };

// src/client/CodexRelayControls.tsx
var import_jsx_runtime18 = require("react/jsx-runtime");
var ENDPOINT = "/api/relay/codex/telemetry";
var REFRESH_MS = 6e4;
var readTelemetry = createSharedTelemetryReads();
function object(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}
function percentage(value) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100;
}
function quotaWindow(value) {
  if (!object(value) || !percentage(value.usedPercent) || !percentage(value.remainingPercent)) return void 0;
  if (Math.abs(value.usedPercent + value.remainingPercent - 100) > 1) return void 0;
  return {
    usedPercent: value.usedPercent,
    remainingPercent: value.remainingPercent,
    ...typeof value.resetsAt === "number" && Number.isFinite(value.resetsAt) && value.resetsAt >= 0 ? { resetsAt: value.resetsAt } : {}
  };
}
function parseContext(value) {
  if (!object(value)) return { kind: "unavailable" };
  if (value.kind === "unused" && value.usedTokens === 0 && value.contextWindow === null && value.percent === 0) {
    return { kind: "unused", usedTokens: 0, contextWindow: null, percent: 0 };
  }
  if (value.kind === "pending") return { kind: "pending" };
  if ((value.kind === "measured" || value.kind === "estimated") && typeof value.usedTokens === "number" && Number.isSafeInteger(value.usedTokens) && value.usedTokens >= 0 && typeof value.contextWindow === "number" && Number.isSafeInteger(value.contextWindow) && value.contextWindow > 0 && percentage(value.percent) && value.percent === Math.min(100, Math.max(0, Math.round(value.usedTokens / value.contextWindow * 100)))) {
    const sample = { usedTokens: value.usedTokens, contextWindow: value.contextWindow, percent: value.percent };
    if (value.kind === "measured") return { kind: "measured", ...sample };
    if (value.source === "codex-compaction-recompute") {
      return { kind: "estimated", ...sample, source: "codex-compaction-recompute" };
    }
  }
  return { kind: "unavailable" };
}
function nativeSampleDisplaySource(value, fallback = "checking") {
  const context = value === void 0 ? null : parseContext(value);
  if (context?.kind === "measured" || context?.kind === "estimated") return context;
  return {
    measured: false,
    usedTokens: 0,
    contextWindow: null,
    percent: 0,
    state: context?.kind === "unused" ? "unused" : context?.kind === "pending" ? "pending" : context?.kind === "unavailable" ? "unavailable" : fallback
  };
}
function parseTelemetry(value, modelId) {
  if (!object(value) || value.model !== modelId || !object(value.fast) || typeof value.fast.available !== "boolean" || typeof value.fast.enabled !== "boolean") {
    throw new Error("Invalid Codex telemetry");
  }
  const quota = object(value.quota) && value.quota.available !== false ? value.quota : null;
  const context = parseContext(value.context);
  return {
    model: modelId,
    fast: { available: value.fast.available, enabled: value.fast.enabled },
    quota: { weekly: quotaWindow(quota?.weekly), fiveHour: quotaWindow(quota?.fiveHour) },
    context
  };
}
async function requestTelemetry(sessionId, modelId, signal, enabled) {
  const url = `${ENDPOINT}?sessionId=${encodeURIComponent(sessionId)}&modelId=${encodeURIComponent(modelId)}`;
  if (enabled === void 0) {
    const response2 = await readTelemetry(url, { method: "GET", credentials: "same-origin", headers: { accept: "application/json" }, cache: "no-store", signal });
    if (!response2.ok) throw new Error("Codex telemetry request failed");
    return parseTelemetry(response2.body, modelId);
  }
  const response = await fetch(url, {
    method: enabled === void 0 ? "GET" : "POST",
    credentials: "same-origin",
    headers: enabled === void 0 ? { accept: "application/json" } : { accept: "application/json", "content-type": "application/json" },
    ...enabled === void 0 ? {} : { body: JSON.stringify({ sessionId, modelId, enabled }) },
    signal
  });
  if (!response.ok) throw new Error("Codex telemetry request failed");
  return parseTelemetry(await response.json(), modelId);
}
function CodexRelayControls(props) {
  const { directory, sessionId, useSessions, useProjection } = props;
  const preset = useSessions((state2) => sessionPreset(state2.byId[sessionId]));
  const directoryState = (0, import_react16.useSyncExternalStore)(
    (listener) => directory.subscribe(listener),
    () => directory.getSnapshot()
  );
  const nativeContext = useProjection("contextPressure");
  const tokenUsage = useProjection("tokenUsage");
  const usage = tokenUsageFingerprint(tokenUsage);
  const modelId = preset === "relay-codex" && directoryState.current?.provider === "relay-codex" ? directoryState.current.model : null;
  const key = modelId === null ? null : JSON.stringify([String(sessionId), modelId]);
  const [state, setState] = (0, import_react16.useState)(null);
  const scopeRef = (0, import_react16.useRef)(null);
  const label = props.t;
  (0, import_react16.useEffect)(() => {
    if (modelId === null || key === null) {
      scopeRef.current = null;
      return;
    }
    const scope = {
      key,
      controller: null,
      lastRead: -Infinity,
      lastUsage: usage,
      needsRefresh: false,
      pending: false,
      disposed: false,
      refresh: () => {
      }
    };
    scopeRef.current = scope;
    setState({ key, view: null, pending: false, error: null });
    const refresh = (force = false) => {
      if (scope.disposed || scope.pending || document.hidden || !force && (scope.controller !== null || Date.now() - scope.lastRead < REFRESH_MS)) return;
      if (force) scope.controller?.abort();
      scope.lastRead = Date.now();
      scope.needsRefresh = false;
      const controller = new AbortController();
      scope.controller = controller;
      void requestTelemetry(String(sessionId), modelId, controller.signal).then((view2) => {
        if (!controller.signal.aborted && !scope.disposed && scopeRef.current === scope) {
          setState({ key, view: view2, pending: false, error: null });
        }
      }).catch(() => {
        if (!controller.signal.aborted && !scope.disposed && scopeRef.current === scope) {
          setState({ key, view: null, pending: false, error: "read" });
        }
      }).finally(() => {
        if (scope.controller === controller) scope.controller = null;
      });
    };
    scope.refresh = refresh;
    refresh();
    const timer = window.setInterval(() => refresh(scope.needsRefresh), REFRESH_MS);
    const onVisibility = () => {
      refresh(scope.needsRefresh);
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      scope.disposed = true;
      scope.controller?.abort();
      scope.controller = null;
      if (scopeRef.current === scope) scopeRef.current = null;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [key, modelId, sessionId]);
  (0, import_react16.useEffect)(() => {
    const scope = scopeRef.current;
    if (!scope || scope.key !== key || scope.lastUsage === usage) return;
    scope.lastUsage = usage;
    if (usage !== null) {
      scope.needsRefresh = true;
      scope.refresh(true);
    }
  }, [key, usage]);
  const current = key !== null && state?.key === key ? state : null;
  const view = current?.view ?? null;
  const onToggle = () => {
    const scope = scopeRef.current;
    if (!scope || scope.disposed || scope.key !== key || scope.pending || !view?.fast.available || current?.pending) return;
    const enabled = !view.fast.enabled;
    scope.pending = true;
    scope.controller?.abort();
    const controller = new AbortController();
    scope.controller = controller;
    setState({ key: scope.key, view, pending: true, error: null });
    void requestTelemetry(String(sessionId), view.model, controller.signal, enabled).then((next) => {
      if (!controller.signal.aborted && !scope.disposed && scopeRef.current === scope) {
        scope.lastRead = Date.now();
        scope.needsRefresh = false;
        setState({ key: scope.key, view: next, pending: false, error: null });
      }
    }).catch(() => {
      if (!controller.signal.aborted && !scope.disposed && scopeRef.current === scope) {
        setState({ key: scope.key, view, pending: false, error: "write" });
      }
    }).finally(() => {
      scope.pending = false;
      if (scope.controller === controller) scope.controller = null;
      if (scope.needsRefresh && !scope.disposed) scope.refresh(true);
    });
  };
  if (key === null) return null;
  const fast = view?.fast.available ? view.fast : null;
  const quota = view?.quota;
  const stockHasCapacity = nativeContext !== void 0 && nativeContext !== null && typeof nativeContext.contextWindow === "number" && Number.isFinite(nativeContext.contextWindow) && nativeContext.contextWindow > 0 && (typeof nativeContext.projectedTokens === "number" && Number.isFinite(nativeContext.projectedTokens) && nativeContext.projectedTokens >= 0 || typeof nativeContext.pressureTokens === "number" && Number.isFinite(nativeContext.pressureTokens) && nativeContext.pressureTokens >= 0);
  const meterContext = stockHasCapacity ? null : nativeSampleDisplaySource(view?.context, current?.error ? "unavailable" : "checking");
  if (props.placement === "dock") {
    if (usage === null) return null;
    return meterContext ? /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("span", { "data-roy-codex-context-dock": "", children: /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(DshCodexContextMeter, { context: meterContext, label }) }) : null;
  }
  if (!fast && !quota?.weekly && !quota?.fiveHour && !current?.error) return null;
  const quotaItems = [
    ...quota?.weekly ? [{ kind: "weekly", ...quota.weekly }] : [],
    ...quota?.fiveHour ? [{ kind: "fiveHour", ...quota.fiveHour }] : []
  ];
  return /* @__PURE__ */ (0, import_jsx_runtime18.jsxs)("span", { className: CodexRelayControls_default.controls, "data-relay-codex-controls": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(LegacyStyles, { name: "CodexRelayControls" }),
    fast ? /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(
      OpenAICodexFastModeToggle,
      {
        enabled: fast.enabled,
        pending: !!current?.pending,
        label: label(current?.pending ? "relayFastBusy" : fast.enabled ? "relayFastOn" : "relayFastOff"),
        onToggle
      }
    ) : null,
    quotaItems.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime18.jsx)(OpenAICodexQuotaIndicator, { quotas: quotaItems, labels: {
      weekly: "7d",
      fiveHour: "5h",
      remaining: (percent) => label("relayRemaining", { percent }),
      resets: (time2) => label("relayResets", { time: time2 })
    } }) : null,
    current?.error ? /* @__PURE__ */ (0, import_jsx_runtime18.jsx)("span", { role: "alert", className: CodexRelayControls_default.error, children: label(current.error === "write" ? "relayFastWriteError" : "relayFastReadError") }) : null
  ] });
}

// src/client/NativeContextDock.tsx
var import_react17 = require("react");
var import_jsx_runtime19 = require("react/jsx-runtime");
var read = createSharedTelemetryReads();
var ENDPOINT2 = "/api/relay/codex/telemetry";
var NATIVE_CONTEXT_DUPLICATE_SELECTOR = '[data-composer-dock]:has([data-roy-codex-context-dock]) > span:not([data-roy-codex-context-dock]):not(:has([data-roy-codex-context-dock])):has(button[aria-haspopup="dialog"] svg[viewBox="0 0 14 14"] > circle[r="5.5"])';
function NativeContextDock(props) {
  const catalogPreset = props.useSessions((state) => sessionPreset(state.byId[props.sessionId]));
  const preset = props.useProjection("agentPreset") ?? catalogPreset;
  const usage = tokenUsageFingerprint(props.useProjection("tokenUsage"));
  const key = preset === "relay-codex" ? String(props.sessionId) : null;
  const [view, setView] = (0, import_react17.useState)(null);
  (0, import_react17.useEffect)(() => {
    if (key === null) return;
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending || document.hidden || controller.signal.aborted) return;
      pending = true;
      try {
        const response = await read(`${ENDPOINT2}?view=context&sessionId=${encodeURIComponent(key)}`, {
          method: "GET",
          credentials: "same-origin",
          headers: { accept: "application/json" },
          cache: "no-store",
          signal: controller.signal
        });
        const value = response.body;
        if (!response.ok || !value || value.sessionId !== key || typeof value.hasNativeHistory !== "boolean" || !(value.model === null || typeof value.model === "string" && value.model.length <= 160)) {
          throw new Error("Invalid native context view");
        }
        if (!controller.signal.aborted) setView({
          key,
          model: value.model,
          context: value.context
        });
      } catch {
        if (!controller.signal.aborted) setView({ key, model: null, context: { kind: "unavailable" } });
      } finally {
        pending = false;
      }
    };
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 5e3);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [key, usage]);
  const current = view?.key === key ? view : null;
  let display = nativeSampleDisplaySource(current?.context);
  if (key === null) return null;
  if (display.measured === false && display.state === "unused") {
    display = nativeSampleDisplaySource({ kind: "unavailable" });
  }
  const label = (name, args) => {
    const text3 = props.t(name === "relayContextPending" ? "relayContextCompactionPending" : name, args);
    return current?.model && ["relayContextLastSampleDetail", "relayContextEstimatedSampleDetail"].includes(name) ? `${text3} (${current.model})` : text3;
  };
  return /* @__PURE__ */ (0, import_jsx_runtime19.jsxs)("span", { "data-roy-codex-context-dock": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)("style", { children: `${NATIVE_CONTEXT_DUPLICATE_SELECTOR}{display:none!important}` }),
    /* @__PURE__ */ (0, import_jsx_runtime19.jsx)(DshCodexContextMeter, { context: display, label })
  ] });
}

// src/client/TurnWorkbench.tsx
var import_react21 = require("react");

// src/client/TurnControls.tsx
var import_react18 = require("react");
var import_jsx_runtime20 = require("react/jsx-runtime");
var styles4 = `
.roy-turn { display:grid; gap:10px; min-width:0; grid-template-columns:minmax(0,1fr); overflow-wrap:anywhere; line-height:1.5; color:var(--dsw-alias-label-primary) }
.roy-turn .rt-line { display:flex; flex-wrap:wrap; align-items:center; gap:6px }
.roy-turn .rt-note { color:var(--dsw-alias-label-secondary) }
.roy-turn .rt-body { white-space:pre-wrap; max-height:12em; overflow:auto; margin:4px 0 }
.roy-turn .rt-message { flex:1 1 140px; max-height:5em; overflow:auto; white-space:pre-wrap }
.roy-turn .rt-field { display:grid; gap:6px; min-width:0 }
.roy-turn button,.roy-turn textarea { font:inherit; background:transparent; color:inherit; padding:4px 9px; border:1px solid var(--dsw-alias-border-l1); border-radius:8px; box-sizing:border-box }
.roy-turn button:not(:disabled),.roy-turn summary { cursor:pointer }
.roy-turn button:is(:hover:not(:disabled),[aria-pressed=true]),.roy-turn .rt-active { color:var(--dsw-alias-state-business-primary); border-color:currentColor }
.roy-turn button[aria-pressed=true] { font-weight:600 }
.roy-turn button:disabled { opacity:.55; cursor:not-allowed }
.roy-turn :is(button,textarea,summary):focus-visible { outline:2px solid var(--dsw-alias-state-business-primary); outline-offset:1px }
.roy-turn textarea { width:100%; resize:vertical; min-height:52px }
.roy-turn progress { margin:0 6px; width:64px; height:6px; vertical-align:middle; accent-color:var(--dsw-alias-state-business-primary) }
.roy-turn ol { margin:4px 0; padding-inline-start:22px; max-height:12em; overflow:auto }
.roy-turn .rt-compact { border-top:1px solid var(--dsw-alias-border-l1); padding-top:8px }
`;
function TurnControls(props) {
  return /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(SessionControls, { ...props }, props.sessionId);
}
function SessionControls({ data, run, zh: zh3 }) {
  const t = (cn, en3) => zh3 ? cn : en3;
  const [draft, setDraft] = (0, import_react18.useState)(null);
  const [edit, setEdit] = (0, import_react18.useState)(null);
  const [remove, setRemove] = (0, import_react18.useState)(null);
  const [confirm, setConfirm] = (0, import_react18.useState)(null);
  const [pending, setPending] = (0, import_react18.useState)("");
  const [notice, setNotice] = (0, import_react18.useState)("");
  const [error, setError] = (0, import_react18.useState)(false);
  const lock = (0, import_react18.useRef)(false);
  const progress = (0, import_react18.useRef)(null);
  const complete = !!data?.plan && data.plan.done === data.plan.total;
  (0, import_react18.useEffect)(() => {
    if (complete && progress.current) progress.current.open = false;
  }, [complete]);
  if (!data) return null;
  const { plan, compact, inputToken, compactToken } = data;
  const busy = !!pending || data.busy || compact === "pending";
  const staleDraft = draft && draft.token !== inputToken;
  const staleEdit = edit && !data.queue.some((row) => row.token === edit.token);
  const preserved = (text3, clear) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "rt-field", children: [
    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { role: "status", children: t("\u56DE\u5408\u6216\u6D88\u606F\u5DF2\u53D8\u5316\u3002\u65E7\u8349\u7A3F\u4E0D\u4F1A\u53D1\u9001\uFF0C\u53EF\u590D\u5236\u540E\u518D\u6E05\u9664\u3002", "Turn or message changed. Copy this draft before discarding; it will not be sent.") }),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("textarea", { readOnly: true, rows: 2, value: text3, "aria-label": t("\u65E7\u8349\u7A3F", "Previous draft"), onFocus: (e) => e.target.select() }),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy, onClick: clear, children: t("\u6E05\u9664\u8349\u7A3F", "Discard draft") }) })
  ] });
  const compactLabel = {
    idle: data.canCompact ? t("\u4EC5\u538B\u7F29\u5F53\u524D Codex \u4E0A\u4E0B\u6587", "Only the current Codex context") : t("\u9700\u8981\u7A7A\u95F2\u4E14\u5DF2\u8FDE\u63A5\u7684\u7EBF\u7A0B", "Requires an idle, connected thread"),
    pending: t("\u6B63\u5728\u538B\u7F29\uFF0C\u7B49\u5F85 Codex \u786E\u8BA4\u2026", "Compacting \xB7 waiting for Codex\u2026"),
    completed: t("Codex \u5DF2\u5B8C\u6210\u538B\u7F29", "Codex confirmed compaction"),
    failed: t("\u538B\u7F29\u5931\u8D25\u6216\u672A\u83B7\u5B8C\u6210\u786E\u8BA4", "Compaction failed or was not confirmed"),
    timeout: t("\u786E\u8BA4\u8D85\u65F6\uFF0C\u7ED3\u679C\u672A\u77E5\u3002\u672A\u81EA\u52A8\u91CD\u8BD5\u3002", "Timed out. Outcome unknown; not retried.")
  }[compact];
  const act = async (op, args, success = "") => {
    if (busy || lock.current) return;
    lock.current = true;
    setPending(op);
    setNotice("");
    setError(false);
    try {
      await run(op, args);
      if (op === "queue" || op === "steer") setDraft(null);
      if (op === "edit") setEdit(null);
      if (op === "remove") setRemove(null);
      setNotice(success);
    } catch (e) {
      const code = e?.code;
      setError(true);
      setNotice(code === "TURN_BUSY" ? t("\u4EFB\u52A1\u6B63\u5FD9\uFF0C\u8BF7\u7A0D\u540E\u64CD\u4F5C\u3002", "Task busy. Try again later.") : code === "TURN_UNAVAILABLE" ? t("\u5F53\u524D\u4F1A\u8BDD\u6682\u4E0D\u652F\u6301\u6B64\u64CD\u4F5C\u3002", "Action unavailable in this session.") : code === "TURN_INVALID" ? t("\u8BF7\u68C0\u67E5\u8F93\u5165\u5185\u5BB9\u3002", "Check the input.") : op === "queue" || op === "steer" ? t("\u672A\u786E\u8BA4\u9001\u8FBE\u3002\u8BF7\u5148\u67E5\u770B\u4F1A\u8BDD\u6216\u961F\u5217\uFF0C\u907F\u514D\u91CD\u590D\u53D1\u9001\u3002", "Delivery unconfirmed. Check the chat or queue before resending.") : op === "compact" ? t("\u672A\u786E\u8BA4\u538B\u7F29\u8BF7\u6C42\uFF0C\u8BF7\u67E5\u770B\u4E0B\u65B9\u72B6\u6001\u3002", "Request unconfirmed. Check the compaction status below.") : t("\u64CD\u4F5C\u672A\u786E\u8BA4\uFF0C\u8BF7\u68C0\u67E5\u5F53\u524D\u72B6\u6001\u3002", "Action unconfirmed. Check the current state."));
    } finally {
      lock.current = false;
      setPending("");
      setConfirm(null);
    }
  };
  const stages = { completed: t("\u5B8C\u6210", "Done"), inProgress: t("\u8FDB\u884C\u4E2D", "In progress"), pending: t("\u5F85\u5F00\u59CB", "Pending") };
  return /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "roy-turn", children: [
    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("style", { children: styles4 }),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "rt-line", role: "group", "aria-label": t("\u4E0B\u4E00\u56DE\u5408\u6A21\u5F0F", "Next turn mode"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: t("\u4E0B\u4E00\u56DE\u5408", "Next turn") }),
      ["default", "plan"].map((mode) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
        "button",
        {
          type: "button",
          disabled: busy,
          "aria-pressed": data.mode === mode,
          onClick: () => void act("mode", { mode }),
          children: mode === "plan" ? t("\u8BA1\u5212 Plan", "Plan") : t("\u9ED8\u8BA4", "Default")
        },
        mode
      )),
      data.mode === "plan" && /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "rt-note", children: t("\u4EC5\u89C4\u5212\uFF0C\u5207\u6362\u6A21\u5F0F\u4E0D\u4F1A\u53D1\u9001\u6D88\u606F\u3002", "Plan only. Switching modes does not send a message.") })
    ] }),
    plan && /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("details", { ref: progress, children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("summary", { children: [
        plan.ended ? t("\u4E0A\u6B21\u6B65\u9AA4", "Last steps") : t("\u6B65\u9AA4\u8FDB\u5EA6", "Progress"),
        " ",
        plan.done,
        "/",
        plan.total,
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("progress", { "aria-label": t("\u5B8C\u6210\u6B65\u9AA4", "Completed steps"), max: plan.total, value: plan.done }),
        plan.inProgress > 0 && /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
          stages.inProgress,
          " ",
          plan.inProgress,
          " "
        ] }),
        plan.pending > 0 && /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
          stages.pending,
          " ",
          plan.pending,
          " "
        ] }),
        !plan.ended && plan.current
      ] }),
      plan.explanation && /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "rt-note", children: plan.explanation }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("ol", { children: plan.steps.map(({ status, step }, i) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("li", { className: status === "inProgress" ? "rt-active" : "", children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { children: [
          stages[status],
          " \xB7 "
        ] }),
        step
      ] }, i)) }),
      plan.total > plan.steps.length && /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { className: "rt-note", children: t("\u4EC5\u663E\u793A\u524D 64 \u6B65", "Showing the first 64 steps") })
    ] }),
    data.proposal && /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("details", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("summary", { children: t("Codex \u8BA1\u5212\u8349\u6848", "Proposed Codex plan") }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "rt-body", children: data.proposal })
    ] }),
    staleDraft && draft ? preserved(draft.text, () => setDraft(null)) : inputToken && (data.canSteer || data.canQueue) ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "rt-field", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
        "textarea",
        {
          rows: 2,
          maxLength: 8192,
          value: draft?.text ?? "",
          disabled: busy,
          onChange: (e) => setDraft(e.target.value ? { text: e.target.value, token: inputToken } : null),
          "aria-label": t("\u8865\u5145\u6307\u4EE4", "Follow-up instructions"),
          placeholder: t("\u8FFD\u52A0\u5230\u5F53\u524D\u56DE\u5408\uFF0C\u6216\u6392\u5230\u4E0B\u4E00\u56DE\u5408", "Steer this turn or queue for the next one")
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "rt-line", children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
          "button",
          {
            type: "button",
            disabled: busy || !draft?.text.trim() || !data.canSteer,
            onClick: () => draft && void act("steer", { ...draft }, t("Codex \u5DF2\u63A5\u6536\u8FFD\u52A0\u6307\u4EE4", "Codex accepted the instruction")),
            children: t("\u8FFD\u52A0\u5230\u5F53\u524D\u56DE\u5408", "Steer now")
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
          "button",
          {
            type: "button",
            disabled: busy || !draft?.text.trim() || !data.canQueue,
            onClick: () => draft && void act("queue", { ...draft }, t("\u5DF2\u4EA4\u7ED9 DSH \u961F\u5217", "Accepted by DSH")),
            children: t("\u6392\u5230\u4E0B\u4E00\u56DE\u5408", "Queue next")
          }
        )
      ] })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "rt-note", children: t("\u56DE\u5408\u8FD0\u884C\u65F6\uFF0C\u53EF\u5728\u6B64\u8FFD\u52A0\u6307\u4EE4\u6216\u6392\u961F\u3002", "Steer or queue messages here during a turn.") }),
    data.receipts?.map(({ at, text: text3 }, i) => /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "rt-line", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("span", { className: "rt-note", children: [
        t("\u5DF2\u8FFD\u52A0", "Accepted"),
        " \xB7 ",
        new Date(at).toLocaleTimeString()
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "rt-message", children: text3 })
    ] }, `${at}-${i}`)),
    staleEdit && edit && preserved(edit.text, () => setEdit(null)),
    data.queue.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)("div", { className: "rt-field", children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: t("DSH \u5F85\u53D1\u9001\u6587\u672C", "DSH queued texts") }),
      data.queue.map((row) => /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "rt-line", children: edit?.token === row.token ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)(
          "textarea",
          {
            rows: 2,
            "aria-label": t("\u7F16\u8F91\u6392\u961F\u6D88\u606F", "Edit queued text"),
            disabled: busy,
            maxLength: 8192,
            value: edit.text,
            onChange: (e) => setEdit({ ...edit, text: e.target.value })
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy || !edit.text.trim(), onClick: () => void act("edit", { ...edit }, t("\u5DF2\u4FDD\u5B58", "Saved")), children: t("\u4FDD\u5B58", "Save") }),
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy, onClick: () => setEdit(null), children: t("\u53D6\u6D88", "Cancel") })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "rt-message", children: row.text }),
        remove === row.token ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy, onClick: () => void act("remove", { token: row.token }, t("\u5DF2\u4ECE\u961F\u5217\u79FB\u9664", "Removed from queue")), children: t("\u786E\u8BA4\u79FB\u9664", "Confirm removal") }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy, onClick: () => setRemove(null), children: t("\u53D6\u6D88", "Cancel") })
        ] }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy || !!edit, onClick: () => {
            setRemove(null);
            setEdit(row);
          }, children: t("\u7F16\u8F91", "Edit") }),
          /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy, onClick: () => setRemove(row.token), children: t("\u79FB\u9664", "Remove") })
        ] })
      ] }) }, row.token))
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { className: "rt-line rt-compact", children: confirm && confirm === compactToken ? /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { children: t("\u5C06\u8BF7\u6C42 Codex \u538B\u7F29\u4E0A\u4E0B\u6587\uFF0C\u53EF\u80FD\u6D88\u8017\u989D\u5EA6\u3002", "Ask Codex to compact? This may use quota.") }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy || !data.canCompact, onClick: () => void act("compact", { token: confirm }), children: t("\u786E\u8BA4\u538B\u7F29", "Confirm compaction") }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy, onClick: () => setConfirm(null), children: t("\u53D6\u6D88", "Cancel") })
    ] }) : /* @__PURE__ */ (0, import_jsx_runtime20.jsxs)(import_jsx_runtime20.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("button", { type: "button", disabled: busy || !data.canCompact, onClick: () => setConfirm(compactToken), children: t("\u538B\u7F29\u4E0A\u4E0B\u6587", "Compact context") }),
      /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("span", { role: "status", className: "rt-note", children: compactLabel })
    ] }) }),
    (notice || pending) && /* @__PURE__ */ (0, import_jsx_runtime20.jsx)("div", { role: error ? "alert" : "status", children: pending ? t("\u6B63\u5728\u63D0\u4EA4\u2026", "Submitting\u2026") : notice })
  ] });
}

// src/client/TurnActivity.tsx
var import_react19 = require("react");
var import_jsx_runtime21 = require("react/jsx-runtime");
var words = {
  running: ["\u8FD0\u884C\u4E2D", "Running"],
  completed: ["\u5DF2\u5B8C\u6210", "Completed"],
  failed: ["\u5931\u8D25", "Failed"],
  interrupted: ["\u5DF2\u4E2D\u65AD", "Interrupted"],
  pending: ["\u7B49\u5F85\u4E2D", "Pending"],
  ended: ["\u4E0D\u518D\u8DDF\u8E2A", "No longer tracked"],
  closed: ["\u5DF2\u5173\u95ED", "Closed"],
  missing: ["\u672A\u627E\u5230", "Not found"],
  read: ["\u8BFB\u53D6", "Read"],
  search: ["\u641C\u7D22", "Search"],
  listFiles: ["\u5217\u51FA\u6587\u4EF6", "List files"],
  command: ["\u547D\u4EE4", "Command"],
  tool: ["\u5DE5\u5177", "Tool"],
  image: ["\u67E5\u770B\u56FE\u7247", "View image"],
  edit: ["\u4FEE\u6539", "Edit"],
  webSearch: ["\u7F51\u9875\u641C\u7D22", "Web search"],
  message: ["\u6D88\u606F", "Message"]
};
var word = (t, key) => t(...words[key] ?? words.tool);
var time = (t, ms) => ms < 1e3 ? `${ms} ms` : `${(ms / 1e3).toFixed(1)} ${t("\u79D2", "s")}`;
function errorText(t, e) {
  switch (e?.code) {
    case "ACTIVITY_STOP_FAILED":
      return t("\u672A\u80FD\u786E\u8BA4\u7EC8\u7AEF\u5DF2\u505C\u6B62\uFF0C\u8BF7\u5237\u65B0\u5217\u8868\u3002", "Could not confirm that the terminal stopped. Refresh the list.");
    case "ACTIVITY_INVALID":
      return t("\u64CD\u4F5C\u53C2\u6570\u6216\u786E\u8BA4\u65E0\u6548\u3002", "Invalid request or confirmation.");
    case "ACTIVITY_STALE":
    case "TURN_STALE":
      return t("\u7ED1\u5B9A\u6216\u76EE\u6807\u5DF2\u53D8\u66F4\uFF0C\u8BF7\u5237\u65B0\u540E\u91CD\u8BD5\u3002", "Binding or target changed. Refresh and try again.");
    case "TURN_BUSY":
      return t("\u53E6\u4E00\u9879\u64CD\u4F5C\u5C1A\u672A\u7ED3\u675F\uFF0C\u8BF7\u7A0D\u540E\u91CD\u8BD5\u3002", "Another operation is still in progress. Try again shortly.");
    default:
      return t("\u5F53\u524D\u65E0\u6CD5\u8BBF\u95EE\u539F\u751F\u8BB0\u5F55\uFF0C\u8BF7\u68C0\u67E5\u8FDE\u63A5\u6216 CLI \u7248\u672C\u3002", "Native records are unavailable. Check the connection or CLI version.");
  }
}
function Output({ text: text3 }) {
  const ref = (0, import_react19.useRef)(null);
  const follow = (0, import_react19.useRef)(true);
  (0, import_react19.useLayoutEffect)(() => {
    if (ref.current && follow.current) ref.current.scrollTop = ref.current.scrollHeight;
  }, [text3]);
  return /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("pre", { ref, tabIndex: 0, onScroll: ({ currentTarget: el }) => {
    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 12;
  }, children: text3 });
}
function Rows({ groups, t }) {
  return /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(import_jsx_runtime21.Fragment, { children: groups.map((group) => {
    const title = word(t, group.kind);
    const items = group.items.map((row) => /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("details", { "data-state": row.status, children: [
      /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("summary", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("b", { children: title }),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("bdi", { children: row.text }),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("small", { children: [
          word(t, row.status),
          " \xB7 ",
          time(t, row.elapsed),
          row.exit != null && ` \xB7 ${t("\u9000\u51FA\u7801", "exit")} ${row.exit}`
        ] })
      ] }),
      row.reason && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { children: row.reason }),
      row.truncated && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: t("\u8F93\u51FA\u5DF2\u622A\u65AD\uFF0C\u53EA\u4FDD\u7559\u6700\u8FD1\u7247\u6BB5\u3002", "Output truncated to recent text.") }),
      row.output ? /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(Output, { text: row.output }) : !row.reason && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: t("\u6682\u65E0\u8F93\u51FA", "No output yet") })
    ] }, row.key));
    if (items.length === 1) return items[0];
    const failed = group.items.filter((r) => r.status === "failed").length;
    const running = group.items.filter((r) => r.status === "running").length;
    return /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("details", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("summary", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("b", { children: [
          title,
          " \xD7 ",
          items.length
        ] }),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("small", { children: [
          running > 0 && `${word(t, "running")} ${running} `,
          failed > 0 && `${word(t, "failed")} ${failed}`,
          !failed && !running && group.items.every((r) => r.status === "completed") && word(t, "completed")
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { className: "ra-indent", children: items })
    ] }, group.key + ":group");
  }) });
}
function Branch({ agent, agents, run, t }) {
  const [history, setHistory] = (0, import_react19.useState)(null);
  const [busy, setBusy] = (0, import_react19.useState)(false);
  const [error, setError] = (0, import_react19.useState)("");
  const read3 = async () => {
    setError("");
    setBusy(true);
    setHistory(null);
    try {
      const reply = await run("activity.child", { key: agent.key });
      if (reply.key === agent.key) setHistory(reply);
    } catch (e) {
      setError(errorText(t, e));
    } finally {
      setBusy(false);
    }
  };
  const name = agent.name || history?.name || agent.path || `${t("\u5B50\u667A\u80FD\u4F53", "Agent")} ${agents.indexOf(agent) + 1}`;
  return /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("details", { "data-state": agent.status, children: [
    /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("summary", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("bdi", { children: name }),
      " ",
      /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("small", { children: [
        word(t, agent.status),
        " \xB7 ",
        time(t, agent.elapsed)
      ] })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("div", { className: "ra-indent", children: [
      agent.path && agent.path !== name && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: agent.path }),
      agent.reason && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { children: agent.reason }),
      agent.result && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(Output, { text: agent.result }),
      /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(Rows, { groups: agent.groups, t }),
      /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("button", { type: "button", disabled: busy, onClick: read3, children: busy ? t("\u8BFB\u53D6\u4E2D\u2026", "Reading\u2026") : t("\u8BFB\u53D6\u5B50\u4EFB\u52A1\u8BB0\u5F55", "Read child history") }),
      error && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { role: "alert", children: error }),
      history && /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("section", { children: [
        /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: !history.groups.length ? t("\u6CA1\u6709\u53EF\u663E\u793A\u7684\u8BB0\u5F55", "No visible history") : history.truncated ? t("\u6700\u8FD1 40 \u6761\u8BB0\u5F55", "Latest 40 records") : t("\u5B50\u4EFB\u52A1\u8BB0\u5F55\u5FEB\u7167", "Child history snapshot") }),
        /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(Rows, { groups: history.groups, t })
      ] }),
      agents.filter((a) => a.parent === agent.key).map((a) => /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(Branch, { agent: a, agents, run, t }, a.key))
    ] })
  ] });
}
function Terminals({ run, t }) {
  const [list, setList] = (0, import_react19.useState)(null);
  const [confirm, setConfirm] = (0, import_react19.useState)("");
  const [busy, setBusy] = (0, import_react19.useState)(false);
  const [message, setMessage] = (0, import_react19.useState)("");
  async function request(key) {
    setBusy(true);
    setConfirm("");
    setMessage("");
    setList(null);
    try {
      if (key) {
        const reply = await run("activity.stop", { key, confirmed: true });
        if (reply?.stopped !== true) throw { code: "ACTIVITY_STOP_FAILED" };
        setMessage(t("\u7EC8\u7AEF\u5DF2\u505C\u6B62\u3002\u5237\u65B0\u53EF\u67E5\u770B\u5176\u4F59\u7EC8\u7AEF\u3002", "Terminal stopped. Refresh to see the remaining terminals."));
      } else setList(await run("activity.list"));
    } catch (e) {
      setMessage(errorText(t, e));
    } finally {
      setBusy(false);
    }
  }
  return /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("section", { children: [
    /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("b", { children: t("\u540E\u53F0\u7EC8\u7AEF", "Background terminals") }),
    " ",
    /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("button", { type: "button", disabled: busy, onClick: () => request(), children: busy ? t("\u5904\u7406\u4E2D\u2026", "Working\u2026") : t("\u5237\u65B0\u5217\u8868", "Refresh list") }),
    /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { role: "status", children: message }),
    list && (list.terminals.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: t("\u5F53\u524D\u7EBF\u7A0B\u6CA1\u6709\u540E\u53F0\u7EC8\u7AEF\u3002", "No background terminals in this thread.") }) : /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)(import_jsx_runtime21.Fragment, { children: [
      list.truncated && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: t("\u4EC5\u663E\u793A\u524D 48 \u4E2A\u7EC8\u7AEF\u3002", "Only the first 48 terminals are shown.") }),
      list.terminals.map((entry, index) => /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("section", { className: "ra-indent", children: [
        /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("div", { children: [
          "#",
          index + 1,
          " ",
          /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("bdi", { children: entry.command })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("bdi", { children: entry.cwd }) }),
        " ",
        !entry.canStop ? /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: t("\u5F52\u5C5E\u672A\u6838\u5B9E\uFF0C\u4EC5\u53EF\u67E5\u770B", "Ownership not verified \xB7 read-only") }) : entry.key !== confirm ? /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("button", { type: "button", onClick: () => setConfirm(entry.key), children: t("\u505C\u6B62", "Stop") }) : /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("div", { role: "group", "aria-label": t("\u505C\u6B62\u7EC8\u7AEF", "Stop terminal"), children: [
          /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { children: t("\u505C\u6B62\u8FD9\u4E2A\u7EC8\u7AEF\uFF1F\u6B63\u5728\u8FD0\u884C\u7684\u5DE5\u4F5C\u5C06\u4E2D\u65AD\u3002", "Stop this terminal? Running work will be interrupted.") }),
          /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("button", { type: "button", onClick: () => setConfirm(""), children: t("\u53D6\u6D88", "Cancel") }),
          " ",
          /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("button", { type: "button", onClick: () => request(entry.key), children: t("\u786E\u8BA4\u505C\u6B62", "Confirm stop") })
        ] })
      ] }, entry.key))
    ] }))
  ] });
}
function TurnActivity({ data, run, zh: zh3, sessionId, active }) {
  const t = (cn, en3) => zh3 ? cn : en3;
  if (!data || data.sessionId !== sessionId || !data.threadId) return /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: t("\u5C1A\u672A\u7ED1\u5B9A Codex \u7EBF\u7A0B\u3002", "No Codex thread is bound yet.") });
  return /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("section", { "data-relay-activity": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("style", { children: `
      [data-relay-activity]{min-width:0;overflow-wrap:anywhere;line-height:1.6}
      [data-relay-activity] summary{cursor:pointer;padding:3px 0}
      [data-relay-activity] small{color:var(--dsw-alias-label-secondary);font-size:12px}
      [data-relay-activity] pre{white-space:pre-wrap;overflow:auto;max-height:14em;padding:8px;margin:4px 0;border-radius:6px;background:var(--dsw-alias-bg-layer-2);font:12px/1.55 monospace}
      [data-relay-activity] .ra-indent{padding-left:10px;margin:4px 0 8px;border-left:1px solid var(--dsw-alias-border-l2)}
      [data-relay-activity] [data-state=failed]>summary small{font-weight:600;color:var(--dsw-alias-state-error-primary)}
      [data-relay-activity] button{cursor:pointer;background:transparent;color:inherit;border:1px solid var(--dsw-alias-border-l2);font:inherit;border-radius:6px;padding:3px 8px}
      [data-relay-activity] button:hover{background:var(--dsw-alias-interactive-bg-hover)}
      [data-relay-activity] button:disabled{cursor:wait;opacity:.65}
      [data-relay-activity] section{margin-block:6px}
    ` }),
    /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(Terminals, { run, t }, String(active)),
    data.agents.length > 0 && /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("section", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime21.jsxs)("b", { children: [
        t("\u5B50\u667A\u80FD\u4F53", "Subagents"),
        " \xB7 ",
        data.agents.length
      ] }),
      data.agents.filter((a) => !a.parent).map((a) => /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(Branch, { agent: a, agents: data.agents, run, t }, a.key))
    ] }),
    data.reason && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("div", { role: "status", children: data.reason }),
    data.truncated && /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: t("\u4EC5\u663E\u793A\u8FD1\u671F\u6D3B\u52A8\uFF0C\u5B8C\u6574\u8BB0\u5F55\u8BF7\u67E5\u770B\u4F1A\u8BDD\u3002", "Showing recent activity only. See the conversation for the full log.") }),
    data.groups.length ? /* @__PURE__ */ (0, import_jsx_runtime21.jsx)(Rows, { groups: data.groups, t }) : /* @__PURE__ */ (0, import_jsx_runtime21.jsx)("small", { children: t("\u6682\u65E0\u5DE5\u5177\u6D3B\u52A8\u3002", "No tool activity yet.") })
  ] }, JSON.stringify([sessionId, data.threadId, data.turnId]));
}

// src/client/TurnReview.tsx
var React = __toESM(require("react"), 1);
var import_jsx_runtime22 = require("react/jsx-runtime");
var import_react20 = require("react");
var style = `
.roy-review { min-width:0; color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.5; }
.roy-review .rr-tools { display:flex; align-items:center; flex-wrap:wrap; gap:4px 8px; padding:5px 0; }
.roy-review .rr-note { color:var(--dsw-alias-label-secondary); font-size:12px; overflow-wrap:anywhere; }
.roy-review details { margin-top:5px; border:1px solid var(--dsw-alias-border-l2); border-radius:8px; min-width:0; }
.roy-review summary { display:flex; align-items:center; gap:6px; cursor:pointer; padding:6px 8px; list-style:none; }
.roy-review summary::-webkit-details-marker { display:none; }
.roy-review summary::before { content:'\u203A'; line-height:1; font-size:16px; }
.roy-review details[open]>summary::before { transform:rotate(90deg); }
.roy-review summary:hover,.roy-review button:hover:not(:disabled) { background:var(--dsw-alias-interactive-bg-hover); }
.roy-review .rr-path { flex:1; min-width:0; overflow-wrap:anywhere; unicode-bidi:isolate; }
.roy-review .rr-count { font-variant-numeric:tabular-nums; white-space:nowrap; }
.roy-review .rr-body { padding:0 8px 8px; }
.roy-review button { font:inherit; color:inherit; cursor:pointer; border:1px solid var(--dsw-alias-border-l3); border-radius:6px; padding:3px 7px; background:transparent; }
.roy-review button:disabled { opacity:.6; cursor:default; }
.roy-review .rr-add,.roy-review [data-sign="+"] b { color:var(--dsw-alias-file-diff-added-marker,var(--dsw-alias-state-success-primary)); }
.roy-review .rr-del,.roy-review [data-sign="-"] b,.roy-review [role=alert] { color:var(--dsw-alias-file-diff-deleted-marker,var(--dsw-alias-state-error-primary)); }
.roy-review .rr-code { border-radius:5px; overflow:auto; max-height:min(38vh,380px); font:12px/1.55 ui-monospace,monospace; background:var(--dsw-alias-markdown-code-block); }
.roy-review .rr-code>div { display:grid; grid-template-columns:5ch 5ch 2ch minmax(0,1fr); padding:0 4px; }
.roy-review .rr-code [data-sign="+"] { background:var(--dsw-alias-file-diff-added-bg,var(--dsw-alias-code-diff-added)); }
.roy-review .rr-code [data-sign="-"] { background:var(--dsw-alias-file-diff-deleted-bg,var(--dsw-alias-code-diff-deleted)); }
.roy-review .rr-code [data-sign="@"] { display:block; color:var(--dsw-alias-label-secondary); padding:3px 5px; }
.roy-review .rr-code .rr-num { border:0; text-align:right; padding:0 1ch 0 0; font-variant-numeric:tabular-nums; user-select:none; color:var(--dsw-alias-label-secondary); }
.roy-review .rr-code button.rr-num:hover { text-decoration:underline; }
.roy-review .rr-code code { font:inherit; white-space:pre-wrap; overflow-wrap:anywhere; tab-size:2; unicode-bidi:plaintext; }
.roy-review .rr-confirm { padding:7px; border:1px solid var(--dsw-alias-state-warn-primary); border-radius:7px; overflow-wrap:anywhere; }
`;
function Counts({ added, deleted }) {
  return /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("span", { className: "rr-count", children: [
    /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("span", { className: "rr-add", children: [
      "+",
      added
    ] }),
    " ",
    /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("span", { className: "rr-del", children: [
      "\u2212",
      deleted
    ] })
  ] });
}
function Diff({ view, zh: zh3, open, annotate }) {
  if (!view.rows.length) return /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "rr-note", children: view.unavailable || ["binary", "oversized"].includes(view.kind) ? zh3 ? "\u4E8C\u8FDB\u5236\u3001\u8FC7\u5927\u6216\u7F3A\u5C11\u53EF\u9760\u6587\u672C\u5DEE\u5F02\u3002" : "Binary, too large, or no reliable text comparison." : zh3 ? "\u6CA1\u6709\u6587\u672C\u884C\u53D8\u5316\u3002" : "No changed text lines." });
  return /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)(import_jsx_runtime22.Fragment, { children: [
    view.coarse && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "rr-note", children: zh3 ? "DSH \u4EE5\u6574\u4EFD\u6587\u4EF6\u6BD4\u8F83\u3002" : "DSH compared the entire file." }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "rr-code", dir: "ltr", tabIndex: 0, children: view.rows.map((row, i) => row.mark === "@" ? /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("div", { "data-sign": "@", children: [
      row.text,
      " ",
      annotate && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("button", { type: "button", onClick: () => annotate(row.text), children: zh3 ? "\u8BC4\u8BBA\u6B64\u6BB5" : "Comment on hunk" })
    ] }, i) : /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("div", { "data-sign": row.mark, children: [
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "rr-num", children: row.oldLine }),
      open && row.newLine ? /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
        "button",
        {
          type: "button",
          className: "rr-num",
          "aria-label": zh3 ? `\u6253\u5F00\u7B2C ${row.newLine} \u884C` : `Open line ${row.newLine}`,
          onClick: () => open(row.newLine),
          children: row.newLine
        }
      ) : /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "rr-num", children: row.newLine }),
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("b", { children: row.mark }),
      /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("code", { children: [
        row.text,
        row.noLF && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "rr-note", children: zh3 ? " \u23CE \u65E0\u672B\u5C3E\u6362\u884C" : " \u23CE No final newline" })
      ] })
    ] }, i)) })
  ] });
}
function kindLabel(kind2, zh3) {
  const labels = {
    add: ["\u65B0\u589E", "Added"],
    update: ["\u4FEE\u6539", "Modified"],
    delete: ["\u5220\u9664", "Deleted"],
    move: ["\u79FB\u52A8", "Moved"],
    binary: ["\u4E8C\u8FDB\u5236", "Binary"],
    oversized: ["\u8FC7\u5927", "Large"],
    change: ["\u53D8\u66F4", "Changed"]
  };
  return (labels[kind2] ?? labels.change)[zh3 ? 0 : 1];
}
function FileReview({ file, zh: zh3, run, openFile, data, selected, select, annotate }) {
  const [view, setView] = React.useState();
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const [reviewed, setReviewed] = React.useState(file.reviewed);
  const [undone, setUndone] = React.useState(file.undone);
  const [ticket, setTicket] = React.useState();
  const [confirmed, setConfirmed] = React.useState(false);
  const mounted = React.useRef(false), pending = React.useRef(false);
  React.useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  React.useEffect(() => setReviewed(file.reviewed), [file.reviewed]);
  React.useEffect(() => setUndone(file.undone), [file.undone]);
  const preview = selected === file.id && file.canUndo && !undone ? ticket : void 0;
  React.useEffect(() => {
    setConfirmed(false);
    if (!preview) {
      setTicket(void 0);
      return;
    }
    const timer = setTimeout(() => {
      setTicket(void 0);
      setError(zh3 ? "\u786E\u8BA4\u5DF2\u8FC7\u671F\uFF0C\u8BF7\u91CD\u65B0\u9884\u89C8\u3002" : "Confirmation expired. Preview again.");
    }, Math.max(0, preview.expires - Date.now()));
    return () => clearTimeout(timer);
  }, [preview, zh3]);
  function perform(op, args, use) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    void (async () => {
      try {
        const value = await run(op, { id: file.id, ...args });
        if (mounted.current) await use(value);
      } catch {
        if (mounted.current) setError(["preview", "undo"].includes(op) ? zh3 ? "\u672A\u80FD\u5B89\u5168\u786E\u8BA4\u64A4\u9500\u3002\u8BF7\u6838\u5BF9\u5DE5\u4F5C\u533A\u6587\u4EF6\uFF0C\u52FF\u91CD\u590D\u63D0\u4EA4\u3002" : "Undo not verified. Check the workspace before continuing." : zh3 ? "\u64CD\u4F5C\u4E0D\u53EF\u7528\uFF0C\u8BF7\u68C0\u67E5\u672C\u8F6E\u548C\u6587\u4EF6\u72B6\u6001\u3002" : "Unavailable. Check the turn and file state.");
      } finally {
        pending.current = false;
        if (mounted.current) setBusy(false);
      }
    })();
  }
  function load(workspace = false) {
    perform("diff", { workspace }, setView);
  }
  const kind2 = file.origin === "workspace" ? view?.kind ?? file.kind : file.kind;
  const open = openFile && (undone ? kind2 !== "add" : kind2 !== "delete") ? (line) => perform("open", { line }, async (value) => {
    if (await openFile(value.path, value.line) === false) throw new Error("OPEN");
  }) : void 0;
  return /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("details", { onToggle: (event) => {
    if (event.currentTarget.open) {
      if (!view) load();
    } else if (selected === file.id) select(null);
  }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("summary", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "rr-note", children: kindLabel(kind2, zh3) }),
      /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("span", { className: "rr-path", dir: "ltr", children: [
        file.from && `${file.from} \u2192 `,
        file.path
      ] }),
      undone ? /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "rr-note", children: zh3 ? "\u5DF2\u64A4\u9500" : "Undone" }) : reviewed && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "rr-add", "aria-label": zh3 ? "\u5DF2\u5BA1\u67E5" : "Reviewed", children: "\u2713" }),
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(Counts, { ...file })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("div", { className: "rr-body", "aria-busy": busy, children: [
      /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("div", { className: "rr-tools", children: [
        open && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("button", { type: "button", disabled: busy, onClick: () => open(1), children: zh3 ? "\u5728\u5DE5\u4F5C\u533A\u6253\u5F00" : "Open in workspace" }),
        file.workspace && file.origin !== "workspace" && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("button", { type: "button", disabled: busy || !!preview, onClick: () => load(!view?.workspace), children: view?.workspace ? zh3 ? "\u67E5\u770B Codex \u5DEE\u5F02" : "Codex diff" : zh3 ? "\u67E5\u770B DSH \u5DEE\u5F02" : "DSH diff" }),
        !undone && /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("label", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("input", { type: "checkbox", disabled: busy || !!preview, checked: reviewed, onChange: () => perform("review", { reviewed: !reviewed }, (value) => setReviewed(value.reviewed)) }),
          zh3 ? "\u5DF2\u5BA1\u67E5" : "Reviewed"
        ] }),
        file.canUndo && !preview && !undone && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("button", { type: "button", disabled: busy, onClick: () => {
          select(file.id);
          perform("preview", {}, setTicket);
        }, children: zh3 ? "\u9884\u89C8\u64A4\u9500" : "Preview undo" })
      ] }),
      busy && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { role: "status", className: "rr-note", children: zh3 ? "\u6B63\u5728\u6838\u5BF9\u2026" : "Checking\u2026" }),
      error && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { role: "alert", children: error }),
      preview ? /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("div", { className: "rr-confirm", children: [
        /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("strong", { children: [
          zh3 ? "\u64A4\u9500\u9884\u89C8 \xB7 " : "Undo preview \xB7 ",
          preview.path
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { children: kind2 === "add" ? zh3 ? "\u5C06\u5220\u9664\u8FD9\u4E2A\u65B0\u589E\u6587\u4EF6\u3002" : "This will remove the added file." : kind2 === "delete" ? zh3 ? "\u5C06\u91CD\u65B0\u521B\u5EFA\u5DF2\u5220\u9664\u7684\u6587\u4EF6\u3002" : "This will recreate the deleted file." : zh3 ? "\u4EC5\u6062\u590D\u6B64\u6587\u4EF6\u5728\u672C\u6B21\u7F16\u8F91\u524D\u7684\u5185\u5BB9\u3002" : "Restore only this file\u2019s contents before this edit." }),
        /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(Diff, { view: preview, zh: zh3 }),
        /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("label", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("input", { type: "checkbox", checked: confirmed, disabled: busy, onChange: (e) => setConfirmed(e.target.checked) }),
          zh3 ? "\u5DF2\u6838\u5BF9\u53CD\u5411\u5DEE\u5F02\uFF0C\u786E\u8BA4\u6CA1\u6709\u5176\u4ED6\u7A0B\u5E8F\u5728\u5199\u5165\u6B64\u6587\u4EF6\u3002" : "I checked this reverse diff and no other program is writing to the file."
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("div", { className: "rr-tools", children: [
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("button", { type: "button", disabled: busy, onClick: () => select(null), children: zh3 ? "\u53D6\u6D88" : "Cancel" }),
          /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("button", { type: "button", className: "rr-del", disabled: busy || !confirmed, onClick: () => {
            select(null);
            perform("undo", { token: preview.token, confirm: true }, () => {
              setUndone(true);
              setReviewed(true);
            });
          }, children: zh3 ? "\u786E\u8BA4\u64A4\u9500\u6B64\u6587\u4EF6" : "Confirm undo for this file" })
        ] })
      ] }) : /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)(import_jsx_runtime22.Fragment, { children: [
        view?.workspace && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "rr-note", children: zh3 ? "DSH \u5DE5\u4F5C\u533A\u5FEB\u7167\u53EF\u80FD\u5305\u542B\u4F60\u7684\u540C\u671F\u7F16\u8F91\u3002" : "DSH workspace snapshots may include your own edits." }),
        file.series && !view?.workspace && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "rr-note", children: zh3 ? "\u6309\u7F16\u8F91\u987A\u5E8F\u663E\u793A\uFF0C\u884C\u6570\u4E3A\u7D2F\u8BA1\u503C\u3002" : "Edits in order; counts are cumulative." }),
        undone && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { role: "status", className: "rr-note", children: zh3 ? "\u5DF2\u64A4\u9500\u3002\u4E0B\u65B9\u4FDD\u7559\u672C\u8F6E\u539F\u59CB\u5DEE\u5F02\u3002" : "Undone. Original turn diff retained below." }),
        view && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(
          Diff,
          {
            view,
            zh: zh3,
            open: undone ? void 0 : open,
            annotate: annotate && ((hunk) => annotate(`${file.path} \xB7 ${view.workspace ? "DSH" : "Codex"} ${hunk}`))
          }
        ),
        !view && !busy && error && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("button", { type: "button", onClick: () => load(), children: zh3 ? "\u91CD\u8BD5\u5DEE\u5F02" : "Retry diff" }),
        !undone && !file.canUndo && !data?.active && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "rr-note", children: file.conflict ? zh3 ? "\u6587\u4EF6\u6216\u6743\u9650\u53EF\u80FD\u5DF2\u53D8\u5316\uFF0C\u64A4\u9500\u5DF2\u9501\u5B9A\u3002" : "File or permission may have changed. Undo locked." : zh3 ? "\u4EC5\u5BA1\u67E5\uFF1A\u6CA1\u6709\u53EF\u9A8C\u8BC1\u7684\u72EC\u7ACB\u7F16\u8F91\u6216\u5199\u5165\u6743\u9650\u3002" : "Review only: no verified isolated edit or write permission." })
      ] })
    ] })
  ] });
}
function TurnReview(props) {
  const { data, zh: zh3 } = props;
  const [selected, select] = React.useState(null);
  if (!data?.files?.length) return /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { role: "status", children: data?.partial ? zh3 ? "\u672C\u8F6E\u53D8\u66F4\u8D85\u51FA\u5DE5\u4F5C\u533A\u8303\u56F4\u6216\u65E0\u6CD5\u89E3\u6790\uFF0C\u6682\u65E0\u53EF\u5BA1\u67E5\u7684\u6587\u4EF6\u3002" : "Changes are outside this workspace or could not be parsed. No files to review." : zh3 ? "\u672C\u8F6E\u5C1A\u65E0\u53EF\u5C55\u793A\u7684\u6587\u4EF6\u53D8\u66F4\u3002" : "No file changes to show for this turn." });
  return /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("section", { className: "roy-review", "aria-label": zh3 ? "\u672C\u8F6E\u6587\u4EF6\u5BA1\u67E5" : "Review this turn", children: [
    /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("style", { children: style }),
    /* @__PURE__ */ (0, import_jsx_runtime22.jsxs)("div", { className: "rr-tools", children: [
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("strong", { children: zh3 ? `\u672C\u8F6E ${data.total} \u4E2A\u6587\u4EF6` : `${data.total} ${data.total === 1 ? "file" : "files"} this turn` }),
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)(Counts, { ...data }),
      /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("span", { className: "rr-note", children: zh3 ? "\u70B9\u51FB\u65B0\u884C\u53F7\u5B9A\u4F4D" : "Select a new line number to open it" })
    ] }),
    data.partial && /* @__PURE__ */ (0, import_jsx_runtime22.jsx)("div", { className: "rr-note", children: zh3 ? "\u4EC5\u663E\u793A\u8303\u56F4\u5185\u53EF\u89E3\u6790\u7684\u53D8\u66F4\uFF0C\u7EDF\u8BA1\u53EF\u80FD\u4E0D\u5B8C\u6574\u3002" : "Only supported workspace changes are shown. Counts may be incomplete." }),
    data.files.map((file) => /* @__PURE__ */ (0, import_react20.createElement)(FileReview, { ...props, file, key: `${props.sessionId}:${data.turnId}:${file.id}`, selected, select }))
  ] });
}

// src/client/TurnWorkbench.tsx
var import_jsx_runtime23 = require("react/jsx-runtime");
function openReviewedFile(ctx, sessionId, path, line) {
  const root = ctx.sessions.list.getSnapshot().byId[sessionId]?.cwd?.replaceAll("\\", "/").replace(/\/+$/, "");
  const file = path.replaceAll("\\", "/");
  const browser = ctx.get("sidebarRight");
  if (browser?.mounted?.getSnapshot() !== sessionId || !root || !file.startsWith(root + "/") || !Number.isSafeInteger(line) || line < 1 || !browser?.openResource) throw invalid2("REVIEW_UNAVAILABLE");
  const parts = file.slice(root.length + 1).split("/");
  if (parts.some((p) => !p || p === ".." || p === "." || p.includes(":"))) throw invalid2("REVIEW_UNAVAILABLE");
  const address = "dsh-resource://file/session/" + encodeURIComponent(sessionId) + "/" + parts.map((p) => encodeURIComponent(p)).join("/");
  browser.openResource(address, { params: { line } });
}
var sections = ["controls", "review", "activity"];
var invalid2 = (code = "TURN_UNAVAILABLE") => Object.assign(Error("Relay task unavailable"), { code });
var icons = { controls: ListChecks, review: Files, activity: Activity };
var typeId = "dsh-codex-relay-roy/workbench";
var kind = "roy-codex-workbench";
function installWorkbench(ctx) {
  ctx.inject(["sidebarRightTabs", "sidebarRight"], (scope) => {
    const t = scope.locale.bind("relay.codex");
    scope.effect(() => scope.sidebarRightTabs.register({
      id: typeId,
      kind,
      keepMounted: true,
      title: () => t("workbenchLanguage") === "zh" ? "Relay \u5DE5\u4F5C\u53F0" : "Relay workbench"
    }), "relay: workbench tab");
    const inject2 = (sessionId) => ({
      rpc: (method, payload, signal) => {
        if (scope.sidebarRight.mounted.getSnapshot() !== sessionId) throw invalid2("TURN_STALE");
        return scope.connection.rpc.call("/relay-codex-workbench", method, payload, signal);
      },
      openPanel: () => {
        if (scope.sidebarRight.mounted.getSnapshot() !== sessionId) throw invalid2("TURN_STALE");
        scope.sidebarRight.openTab(kind);
      },
      openFile: (path, line) => openReviewedFile(scope, sessionId, path, line)
    });
    scope.slots.inject("sidebar.right.pane.tab", () => scope.slots.register({ name: "sidebar.right.pane.tab", key: typeId, locale: "relay.codex", inject: inject2 }, Panel));
    scope.slots.inject("conversation.composer.dock", () => scope.slots.register({ name: "conversation.composer.dock", id: kind, order: 12, locale: "relay.codex", inject: inject2 }, Dock));
  });
}
function useRelay(props) {
  const saved = props.useSessions((state) => sessionPreset(state.byId[props.sessionId]));
  return (props.useProjection("agentPreset") ?? saved) === "relay-codex";
}
function Panel(props) {
  const { tab } = props.useTabInfo();
  if (!useRelay(props)) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(Workbench, { ...props, shown: tab.visible, dock: false }, props.sessionId);
}
function Dock(props) {
  if (!useRelay(props)) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(Workbench, { ...props, shown: false, dock: true }, props.sessionId);
}
function Workbench({ sessionId, t, rpc, openFile, shown, openPanel, dock }) {
  const zh3 = t("workbenchLanguage") === "zh";
  const [tab, setTab] = (0, import_react21.useState)("controls");
  const [view, setView] = (0, import_react21.useState)(null), [bad, setBad] = (0, import_react21.useState)(false);
  const [cache, setCache] = (0, import_react21.useState)({});
  const [refresh, tick] = (0, import_react21.useState)(0), [pending, setPending] = (0, import_react21.useState)(false);
  const [notice, setNotice] = (0, import_react21.useState)("");
  const [notes, setNotes] = (0, import_react21.useState)("");
  const [copied, setCopied] = (0, import_react21.useState)("");
  const noteField = (0, import_react21.useRef)(null);
  const annotate = (location) => {
    setCopied("");
    setNotes((previous) => `${previous}${previous ? "\n" : ""}${location}: `);
    window.requestAnimationFrame(() => {
      const el = noteField.current;
      if (el) {
        el.focus();
        el.setSelectionRange(el.value.length, el.value.length);
      }
    });
  };
  const lock = (0, import_react21.useRef)(null), generation = (0, import_react21.useRef)(0);
  const target = shown ? tab : "summary";
  const latest = (0, import_react21.useRef)(null);
  const label = (cn, en3) => zh3 ? cn : en3;
  const tabs = { controls: label("\u4EFB\u52A1", "Task"), review: label("\u6587\u4EF6", "Files"), activity: label("\u6267\u884C", "Activity") };
  (0, import_react21.useEffect)(() => () => {
    lock.current?.abort();
    latest.current = null;
  }, []);
  (0, import_react21.useEffect)(() => {
    if (!dock && !shown) {
      latest.current = null;
      return;
    }
    let stopped = false, timer, request = null;
    const serial = ++generation.current;
    async function load() {
      if (stopped || document.hidden || request) return;
      const controller = new AbortController();
      request = controller;
      const timeout = window.setTimeout(() => controller.abort(), 8e3);
      let fast = false;
      try {
        const result = await rpc("status", { sessionId, tab: target }, controller.signal);
        if (stopped || serial !== generation.current) return;
        const value = result?.value;
        if (controller.signal.aborted || !result?.ok || value?.sessionId !== sessionId || value.tab !== target || !value.summary || typeof value.stamp !== "string") throw invalid2();
        fast = value.active || value.phase === "starting" || value.phase === "settling" || value.summary.compact === "pending";
        latest.current = value;
        setBad(false);
        setView(value);
        setCache((prev) => {
          const next = { ...prev };
          for (const s2 of sections) if (s2 !== "controls" && next[s2]?.stamp !== value.stamp) delete next[s2];
          if (target !== "summary") next[target] = value;
          return next;
        });
      } catch {
        if (!stopped && serial === generation.current) {
          latest.current = null;
          setBad(true);
        }
      } finally {
        window.clearTimeout(timeout);
        request = null;
        if (!stopped && !document.hidden) timer = window.setTimeout(load, shown ? fast ? 750 : 2500 : fast ? 1800 : 6500);
      }
    }
    const visibility = () => {
      window.clearTimeout(timer);
      if (!document.hidden) void load();
    };
    void load();
    document.addEventListener("visibilitychange", visibility);
    return () => {
      stopped = true;
      request?.abort();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [sessionId, rpc, target, refresh, shown, dock]);
  const run = (0, import_react21.useCallback)(async (op, args = {}) => {
    const stamp = latest.current?.stamp;
    if (!stamp || lock.current) throw invalid2("TURN_BUSY");
    const controller = new AbortController();
    lock.current = controller;
    setPending(true);
    const timeout = window.setTimeout(() => controller.abort(), 35e3);
    const tracked = ["undo", "activity.stop"].includes(op);
    if (tracked) setNotice(zh3 ? "\u6B63\u5728\u6838\u5BF9\u64CD\u4F5C\u7ED3\u679C\u2026" : "Checking result\u2026");
    try {
      const nonce = window.crypto.randomUUID?.() ?? Array.from(window.crypto.getRandomValues(new Uint8Array(16)), (v) => v.toString(16).padStart(2, "0")).join("");
      const response = await rpc("action", { sessionId, stamp, op, args, nonce }, controller.signal);
      if (controller.signal.aborted || !response?.ok) throw invalid2(response?.error?.code);
      if (tracked) setNotice(op === "undo" ? zh3 ? "\u6587\u4EF6\u5DF2\u64A4\u9500" : "File reverted" : zh3 ? "\u7EC8\u7AEF\u5DF2\u505C\u6B62" : "Terminal stopped");
      return response.value;
    } catch (e) {
      if (tracked) setNotice(zh3 ? "\u64CD\u4F5C\u7ED3\u679C\u672A\u786E\u8BA4\uFF0C\u8BF7\u91CD\u65B0\u6838\u5BF9\u72B6\u6001\u3002" : "Unconfirmed. Recheck the current state.");
      throw e;
    } finally {
      window.clearTimeout(timeout);
      lock.current = null;
      setPending(false);
      tick((i) => i + 1);
    }
  }, [sessionId, rpc, zh3]);
  const s = view?.summary;
  const compact = s?.compact === "pending";
  const caption = compact ? label("\u538B\u7F29\u4E2D", "Compacting") : s?.total ? `${s.done}/${s.total}` : view?.active ? label("\u8FD0\u884C\u4E2D", "Running") : s?.mode === "plan" ? "Plan" : "";
  const title = label("Relay \u5DE5\u4F5C\u53F0", "Relay workbench");
  if (dock) return /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("span", { className: "roy-workbench", children: [
    /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("style", { children: styles5 }),
    /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)(
      "button",
      {
        type: "button",
        className: "rw-launch",
        title: !bad && s?.current || title,
        "aria-label": title,
        onClick: () => {
          try {
            openPanel?.();
            setNotice("");
          } catch {
            setNotice(label("\u65E0\u6CD5\u6253\u5F00\u4FA7\u680F", "Sidebar unavailable"));
          }
        },
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(ListChecks, { size: 15 }),
          label("\u5DE5\u4F5C\u53F0", "Tasks"),
          !bad && caption && /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("span", { children: caption })
        ]
      }
    ),
    notice && /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("small", { role: "alert", children: notice })
  ] });
  return /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("section", { className: "roy-workbench rw-page", "aria-label": title, children: [
    /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("style", { children: styles5 }),
    /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "rw-panel", children: [
      /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "rw-head", children: [
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("strong", { children: title }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("span", { className: "rw-state", role: "status", children: bad ? label("\u672A\u8FDE\u63A5", "Offline") : view ? { starting: label("\u51C6\u5907\u4E2D", "Starting"), active: label("\u8FD0\u884C\u4E2D", "Running"), settling: label("\u6536\u5C3E\u4E2D", "Finishing"), failed: label("\u672C\u8F6E\u5931\u8D25", "Failed"), aborted: label("\u5DF2\u505C\u6B62", "Stopped"), idle: label("\u5C31\u7EEA", "Ready"), completed: label("\u5DF2\u7ED3\u675F", "Finished") }[view.phase] : label("\u8BFB\u53D6\u4E2D\u2026", "Loading\u2026") }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("button", { type: "button", "aria-label": label("\u91CD\u65B0\u8BFB\u53D6", "Reload"), onClick: () => tick((i) => i + 1), children: /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(RefreshCw, { size: 14 }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { role: "group", className: "rw-tabs", "aria-label": title, children: sections.map((key) => {
        const Icon2 = icons[key];
        const count = key === "controls" ? caption : key === "review" ? s?.files : s?.count;
        return /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("button", { type: "button", "aria-pressed": key === tab, disabled: pending, onClick: () => setTab(key), children: [
          /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(Icon2, { size: 15 }),
          tabs[key],
          !bad && !!count && /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("span", { children: count })
        ] }, key);
      }) }),
      notice && /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("p", { role: "status", children: notice }),
      tab === "review" && notes && /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("div", { className: "rw-notes", children: [
        /* @__PURE__ */ (0, import_jsx_runtime23.jsxs)("label", { children: [
          label("\u5BA1\u67E5\u8349\u7A3F \xB7 \u4EC5\u672C\u6807\u7B7E\u9875\u4FDD\u7559\uFF0C\u4E0D\u81EA\u52A8\u53D1\u9001", "Review draft \xB7 this tab only, never sent automatically"),
          /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("textarea", { ref: noteField, rows: 4, value: notes, onChange: (e) => {
            setNotes(e.target.value);
            setCopied("");
          } })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("button", { type: "button", onClick: async () => {
          try {
            await window.navigator.clipboard.writeText(notes);
            setCopied(label("\u5DF2\u590D\u5236\uFF0C\u53EF\u7C98\u8D34\u5230\u4F1A\u8BDD", "Copied. Paste into the conversation."));
          } catch {
            noteField.current?.select();
            setCopied(label("\u5DF2\u9009\u4E2D\uFF0C\u8BF7\u624B\u52A8\u590D\u5236", "Selected. Copy manually."));
          }
        }, children: label("\u590D\u5236\u5BA1\u67E5\u610F\u89C1", "Copy feedback") }),
        " ",
        /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("span", { role: "status", children: copied })
      ] }),
      bad && /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("p", { role: "alert", children: label("\u672A\u80FD\u8BFB\u53D6\u5F53\u524D Relay \u4F1A\u8BDD\u3002\u8BF7\u68C0\u67E5\u672C\u673A\u8FDE\u63A5\u3001\u5F53\u524D\u914D\u7F6E\u548C\u4F1A\u8BDD\u72B6\u6001\uFF0C\u7136\u540E\u91CD\u65B0\u8BFB\u53D6\u3002", "Check this local Relay session, profile and connection, then reload.") }),
      !bad && (!cache[tab] || target !== view?.tab) && /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("p", { role: "status", children: label("\u6B63\u5728\u8BFB\u53D6\u2026", "Loading\u2026") }),
      sections.map((k) => {
        const row = cache[k];
        if (!row?.data) return null;
        const live = shown && tab === k && !bad && row.stamp === view?.stamp && view.tab === k;
        if (!live && k !== "controls") return null;
        const props = { data: row.data, run: live ? run : async () => {
          throw invalid2("TURN_STALE");
        }, zh: zh3, sessionId, active: row.active, openFile };
        return /* @__PURE__ */ (0, import_jsx_runtime23.jsx)("div", { hidden: !live, className: "rw-body", children: k === "controls" ? /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(TurnControls, { ...props }) : k === "review" ? /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(TurnReview, { ...props, annotate }) : /* @__PURE__ */ (0, import_jsx_runtime23.jsx)(TurnActivity, { ...props }) }, k);
      })
    ] })
  ] });
}
var styles5 = `
.roy-workbench { display:inline-flex; min-width:0; align-items:center; font:inherit; color:var(--dsw-alias-label-secondary) }
.roy-workbench .rw-launch,.roy-workbench .rw-head button,.roy-workbench .rw-tabs button { display:inline-flex; gap:5px; align-items:center; font:inherit; font-size:12px; background:transparent; color:inherit; padding:4px 7px; border:1px solid transparent; border-radius:7px; cursor:pointer; white-space:nowrap }
.roy-workbench.rw-page {display:block;box-sizing:border-box;min-height:0;height:100%;width:100%;overflow:auto;overscroll-behavior:contain}
.roy-workbench .rw-panel { margin:0 auto; padding:14px; max-width:950px; color:var(--dsw-alias-label-primary); font-size:13px; line-height:1.45; box-sizing:border-box; text-align:left; white-space:normal }
.roy-workbench .rw-body[hidden]{display:none}
.roy-workbench .rw-launch {min-width:0;padding-inline:4px;overflow:hidden}
.roy-workbench .rw-launch svg {flex-shrink:0}
@media(max-width:660px){.roy-workbench .rw-launch span{display:none}}
.roy-workbench .rw-head,.roy-workbench .rw-tabs {display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.roy-workbench .rw-state{margin-inline-end:auto;color:var(--dsw-alias-label-secondary);font-size:12px}
.roy-workbench .rw-tabs{margin:10px 0 12px;padding:3px;background:var(--dsw-alias-bg-layer-2);border-radius:10px}
.roy-workbench .rw-tabs button{flex:1;justify-content:center;min-height:30px;font-size:13px}
.roy-workbench .rw-tabs button[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-border-l2);font-weight:600}
.roy-workbench :is(.rw-launch,.rw-head button,.rw-tabs button):hover {background:var(--dsw-alias-interactive-bg-hover)}
.roy-workbench :is(button,textarea,summary):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:1px}
.roy-workbench [role=alert]{color:var(--dsw-alias-state-error-primary)}
.roy-workbench .rw-body{min-width:0;overflow-wrap:anywhere}
.roy-workbench .rw-notes{padding:8px 0;font-size:12px}
.roy-workbench .rw-notes :is(textarea,button){color:inherit;font:inherit;border:1px solid var(--dsw-alias-border-l2);border-radius:7px;background:transparent;padding:5px}
.roy-workbench .rw-notes textarea{display:block;width:100%;box-sizing:border-box;resize:vertical;margin:4px 0}
.roy-workbench .rw-notes button{cursor:pointer}
`;

// src/client/install-codex-stats.mjs
var import_react24 = require("react");

// src/client/CodexStatsPills.tsx
var import_react23 = require("react");
var import_dsh_client_ui_primitives4 = require("@deepseek-ai/dsh-client-ui-primitives");

// codex-performance.mjs
var ROY_CODEX_PERFORMANCE_KEY = "royCodexPerformance";
var ROY_PERFORMANCE_REASONS = Object.freeze([
  "missing-current-route",
  "unsupported-route",
  "missing-session",
  "no-current-step",
  "pending",
  "route-mismatch",
  "session-mismatch",
  "epoch-mismatch",
  "selection-changed",
  "historical-sample",
  "missing-step-boundary",
  "ambiguous-step",
  "retry-or-parallel",
  "interrupted",
  "missing-usage",
  "invalid-usage",
  "missing-reasoning",
  "missing-timing",
  "invalid-timing",
  "missing-provenance",
  "no-generation-clock",
  "no-visible-output",
  "end-to-end-reference",
  "observed-nonreasoning-reference",
  "missing-first-token-time",
  "invalid-first-token-time",
  "dsh-observed-output-reference"
]);
var safeUint = (value) => Number.isSafeInteger(value) && value >= 0;
var id = (value) => typeof value === "string" && value.trim().length > 0 && value.length <= 256 && !/[\x00-\x1f\x7f]/.test(value) ? value : null;
var zeroCoverage = () => ({ matchedSteps: 0, timedSteps: 0, knownOutputSteps: 0 });
var unknownRoyPerformance = (reason = "missing-provenance") => ({
  state: "unknown",
  kind: "end-to-end-nonreasoning",
  reason
});
var unknownRoyModelDecode = () => ({ state: "unknown", reason: "no-generation-clock" });
var unknownRoyStatistical = (reason = "missing-first-token-time") => ({
  state: "unknown",
  kind: "dsh-observed-output",
  reason
});
var unknownStepMetrics = (reason) => ({ reference: unknownRoyPerformance(reason), statistical: unknownRoyStatistical(reason) });
function royPerformanceRoute(value) {
  const provider = id(value?.provider), model = id(value?.model);
  return provider && model ? { provider, model } : null;
}
function sameRoyPerformanceRoute(left, right) {
  return !!left && !!right && left.provider === right.provider && left.model === right.model;
}
function isRoyCodexPerformanceRoute(route) {
  return !!royPerformanceRoute(route) && ["relay-codex", "openai-codex"].includes(route.provider);
}
function statisticalRate(outputTokens, observedDurationMs) {
  if (!safeUint(outputTokens) || !safeUint(observedDurationMs) || observedDurationMs === 0) return unknownRoyStatistical("invalid-timing");
  const tokensPerSecond = outputTokens / (observedDurationMs / 1e3);
  if (!Number.isFinite(tokensPerSecond) || tokensPerSecond < 0 || tokensPerSecond > Number.MAX_SAFE_INTEGER) return unknownRoyStatistical("invalid-timing");
  return {
    state: "available",
    kind: "dsh-observed-output",
    outputTokens,
    observedDurationMs,
    tokensPerSecond,
    reason: "dsh-observed-output-reference"
  };
}
function referenceRate(tokens, durationMs, kind2 = "end-to-end-nonreasoning") {
  if (!safeUint(tokens) || !safeUint(durationMs) || durationMs === 0) return unknownRoyPerformance("invalid-timing");
  if (tokens === 0) return unknownRoyPerformance("no-visible-output");
  const tokensPerSecond = tokens / durationMs * 1e3;
  if (!Number.isFinite(tokensPerSecond) || tokensPerSecond < 0 || tokensPerSecond > Number.MAX_SAFE_INTEGER) {
    return unknownRoyPerformance("invalid-timing");
  }
  return {
    state: "available",
    kind: kind2,
    tokens,
    durationMs,
    tokensPerSecond,
    reason: kind2 === "end-to-end-nonreasoning" ? "end-to-end-reference" : "observed-nonreasoning-reference"
  };
}
function unknownSelection(owner, reason) {
  return {
    version: 2,
    sessionId: id(owner?.sessionId),
    epoch: safeUint(owner?.epoch) ? owner.epoch : 0,
    route: royPerformanceRoute(owner?.route),
    turn: null,
    step: null,
    coverage: zeroCoverage(),
    ...unknownStepMetrics(reason),
    decode: unknownRoyModelDecode()
  };
}
function selectRoyCodexPerformance(view, current) {
  if (!royPerformanceRoute(current?.route)) return unknownSelection(current, "missing-current-route");
  if (!isRoyCodexPerformanceRoute(current.route)) return unknownSelection(current, "unsupported-route");
  if (!id(current?.sessionId) || view?.sessionId !== current.sessionId) return unknownSelection(current, "session-mismatch");
  if (!sameRoyPerformanceRoute(view.route, current.route)) return unknownSelection(current, "route-mismatch");
  if (!safeUint(view.epoch) || current.epoch !== void 0 && current.epoch !== view.epoch) return unknownSelection(current, "epoch-mismatch");
  if (view.version !== 2 || !view.reference || !["unknown", "available"].includes(view.reference.state) || view.reference.kind !== "end-to-end-nonreasoning" || !view.statistical || !["unknown", "available"].includes(view.statistical.state) || view.statistical.kind !== "dsh-observed-output") {
    return unknownSelection(current, "missing-provenance");
  }
  if (view.statistical.state === "available") {
    const expected = statisticalRate(view.statistical.outputTokens, view.statistical.observedDurationMs);
    if (expected.state !== "available" || expected.tokensPerSecond !== view.statistical.tokensPerSecond) return unknownSelection(current, "missing-provenance");
  }
  if (view.reference.state === "available") {
    const expected = referenceRate(view.reference.tokens, view.reference.durationMs);
    if (expected.state !== "available" || expected.tokensPerSecond !== view.reference.tokensPerSecond) return unknownSelection(current, "missing-provenance");
  }
  return { ...view, decode: unknownRoyModelDecode() };
}
function createRoyPerformanceSelectionFence() {
  let floor = null, pending = false, lastView = null;
  return {
    invalidate(view = lastView) {
      pending = true;
      floor = id(view?.sessionId) && safeUint(view?.epoch) ? { sessionId: view.sessionId, epoch: view.epoch } : null;
    },
    select(view, current) {
      const selected = selectRoyCodexPerformance(view, current);
      lastView = view ?? lastView;
      if (!pending) return selected;
      if (!view || view.sessionId !== selected.sessionId || view.epoch !== selected.epoch || !sameRoyPerformanceRoute(view.route, selected.route)) return selected;
      if (!floor || floor.sessionId !== selected.sessionId) {
        floor = { sessionId: selected.sessionId, epoch: selected.epoch };
        return unknownSelection(current, "selection-changed");
      }
      if (selected.epoch <= floor.epoch) return unknownSelection(current, "selection-changed");
      pending = false;
      floor = null;
      return selected;
    }
  };
}

// src/client/codex-stats-display.mjs
var isCodexStatsRoute = isRoyCodexPerformanceRoute;
function formatDshStatisticalRate(value) {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) return null;
  return value >= 10 ? String(Math.round(value)) : String(Math.round(value * 10) / 10);
}
var CODEX_REFERENCE_REASON_LOCALES = Object.freeze({
  "missing-current-route": "statsRateReasonMissingRoute",
  "unsupported-route": "statsRateReasonUnsupportedRoute",
  "missing-session": "statsRateReasonMissingSession",
  "no-current-step": "statsRateReasonNoStep",
  pending: "statsRateReasonPending",
  "route-mismatch": "statsRateReasonRouteMismatch",
  "session-mismatch": "statsRateReasonSessionMismatch",
  "epoch-mismatch": "statsRateReasonEpochMismatch",
  "selection-changed": "statsRateReasonSelectionChanged",
  "historical-sample": "statsRateReasonHistorical",
  "missing-step-boundary": "statsRateReasonMissingBoundary",
  "ambiguous-step": "statsRateReasonAmbiguousStep",
  "retry-or-parallel": "statsRateReasonRetryParallel",
  interrupted: "statsRateReasonInterrupted",
  "missing-usage": "statsRateReasonMissingUsage",
  "invalid-usage": "statsRateReasonInvalidUsage",
  "missing-reasoning": "statsRateReasonMissingReasoning",
  "missing-first-token-time": "statsRateReasonMissingFirst",
  "invalid-first-token-time": "statsRateReasonInvalidFirst",
  "missing-timing": "statsRateReasonMissingTiming",
  "invalid-timing": "statsRateReasonInvalidTiming",
  "missing-provenance": "statsRateReasonMissingProvenance",
  "no-generation-clock": "statsRateReasonNoClock",
  "no-visible-output": "statsRateReasonNoOutput"
});
function codexReferenceReasonLocale(reason) {
  return typeof reason === "string" && Object.hasOwn(CODEX_REFERENCE_REASON_LOCALES, reason) ? CODEX_REFERENCE_REASON_LOCALES[reason] : "statsRateReferenceUnknown";
}
function createCodexStatsSelectionTracker() {
  const fence = createRoyPerformanceSelectionFence();
  const awaitingBaseline = /* @__PURE__ */ new Map();
  let previous, hasConfirmedRoute = false, sawUserSelection = false, sawOwnerBoundary = false;
  const invalidate = (owner) => {
    fence.invalidate(owner.view);
    if (owner.view?.sessionId !== owner.sessionId || !Number.isSafeInteger(owner.view?.epoch) || owner.view.epoch < 0) {
      awaitingBaseline.delete(owner.sessionId);
      awaitingBaseline.set(owner.sessionId, true);
      while (awaitingBaseline.size > 8) awaitingBaseline.delete(awaitingBaseline.keys().next().value);
    }
  };
  return {
    observe(state, owner) {
      const route = royPerformanceRoute(state?.current);
      const key = JSON.stringify([owner.sessionId, route?.provider, route?.model]);
      const pending = state?.pending;
      const ownerChanged = previous && (previous.directory !== owner.directory || previous.sessionId !== owner.sessionId || previous.projectionSource !== owner.projectionSource || previous.sessionSource !== owner.sessionSource);
      const userSelection = pending != null && (!previous || previous.pending !== pending);
      const initialConfirmation = previous && previous.key !== key && route !== null && !hasConfirmedRoute && !sawUserSelection && !sawOwnerBoundary && !ownerChanged && !userSelection && previous.pending == null && pending == null;
      if (ownerChanged || userSelection || previous && previous.key !== key && !initialConfirmation) {
        invalidate(previous ?? owner);
      }
      if (ownerChanged) sawOwnerBoundary = true;
      if (userSelection) sawUserSelection = true;
      if (route !== null) hasConfirmedRoute = true;
      previous = {
        key,
        pending,
        directory: owner.directory,
        view: owner.view,
        sessionId: owner.sessionId,
        projectionSource: owner.projectionSource,
        sessionSource: owner.sessionSource
      };
    },
    select(view, current) {
      if (awaitingBaseline.has(current.sessionId) && view?.sessionId === current.sessionId && Number.isSafeInteger(view.epoch) && view.epoch >= 0) {
        fence.invalidate(view);
        awaitingBaseline.delete(current.sessionId);
      }
      return fence.select(view, current);
    }
  };
}
function fallbackSessionStats(nodes) {
  const turns = /* @__PURE__ */ new Set();
  let steps = 0, llmMs = 0, toolMs = 0, ttftMs = 0, ttftSteps = 0;
  for (const node of nodes ?? []) {
    if (node.kind === "tool-result") {
      if (node.callTime !== null) toolMs += Math.max(0, node.time - node.callTime);
      continue;
    }
    if (node.kind !== "assistant") continue;
    turns.add(node.turn);
    steps += 1;
    const timing = node.timing;
    if (timing !== void 0 && timing.stepStartTime !== null) {
      llmMs += Math.max(0, timing.completedTime - timing.stepStartTime);
    }
    if (timing !== void 0 && timing.stepStartTime !== null && timing.firstTokenTime !== null) {
      ttftMs += Math.max(0, timing.firstTokenTime - timing.stepStartTime);
      ttftSteps += 1;
    }
  }
  return { turns: turns.size, steps, llmMs, toolMs, ttftMs, ttftSteps, decodeMs: 0, decodeTokens: 0 };
}
function maskCodexSessionStats(projected, nodes) {
  const stats = projected ?? fallbackSessionStats(nodes);
  return { ...stats, decodeMs: 0, decodeTokens: 0 };
}

// src/client/CodexStatsPills.module.css
var CodexStatsPills_default = { "root": "royStats_root", "anchor": "royStats_anchor", "pill": "royStats_pill", "label": "royStats_label", "panel": "royStats_panel", "title": "royStats_title", "scope": "royStats_scope", "details": "royStats_details", "note": "royStats_note" };

// src/client/NativeTurnRate.tsx
var import_react22 = require("react");
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");

// codex-turn-throughput.mjs
var uint = (value) => Number.isSafeInteger(value) && value >= 0;
function isNativeTurnThroughput(value) {
  return value?.state === "available" && uint(value.outputTokens) && uint(value.durationMs) && value.durationMs > 0 && Number.isFinite(value.tokensPerSecond) && value.tokensPerSecond >= 0 && value.tokensPerSecond === value.outputTokens / (value.durationMs / 1e3);
}

// src/client/NativeTurnRate.tsx
var import_jsx_runtime24 = require("react/jsx-runtime");
var read2 = createSharedTelemetryReads();
function NativeTurnRate({ sessionId, refreshKey, label }) {
  const [view, setView] = (0, import_react22.useState)(null);
  const dialog = useRelayAnchoredDialog();
  (0, import_react22.useEffect)(() => {
    const controller = new AbortController();
    let pending = false;
    const refresh = async () => {
      if (pending || document.hidden || controller.signal.aborted) return;
      pending = true;
      try {
        const response = await read2(`/api/relay/codex/telemetry?view=performance&sessionId=${encodeURIComponent(sessionId)}`, {
          method: "GET",
          credentials: "same-origin",
          headers: { accept: "application/json" },
          cache: "no-store",
          signal: controller.signal
        });
        const body = response.body;
        if (!response.ok || body?.sessionId !== sessionId || !(body.model === null || typeof body.model === "string" && body.model.trim() && body.model.length <= 160)) throw Error("Invalid native rate view");
        const value2 = body.throughput;
        const throughput = body.model && isNativeTurnThroughput(value2) ? value2 : value2?.state === "pending" ? { state: "pending" } : { state: "unknown", reason: value2?.reason };
        if (!controller.signal.aborted) setView({ sessionId, model: body.model, throughput });
      } catch {
        if (!controller.signal.aborted) setView({ sessionId, model: null, throughput: { state: "unknown" } });
      } finally {
        pending = false;
      }
    };
    void refresh();
    const timer = window.setInterval(() => {
      void refresh();
    }, 5e3);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [sessionId, refreshKey]);
  const current = view?.sessionId === sessionId ? view : null;
  const value = current?.throughput;
  const available = isNativeTurnThroughput(value);
  const rate = available ? formatDshStatisticalRate(value.tokensPerSecond) : null;
  const caption = available ? label("nativeRateCaption", { rate }) : label(value?.state === "pending" ? "nativeRatePending" : "nativeRateUnknown");
  const reason = value?.state === "pending" ? "nativeRatePendingDetail" : value?.reason === "missing-baseline" ? "nativeRateMissingBaseline" : value?.reason === "missing-duration" ? "nativeRateMissingDuration" : "nativeRateUnavailable";
  const tooltip = `${caption} \u2014 ${label("nativeRatePurpose")}`;
  return /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("span", { ...dialog.anchorProps, className: CodexStatsPills_default.anchor, "data-native-turn-rate": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(LegacyStyles, { name: "CodexStatsPills" }),
    /* @__PURE__ */ (0, import_jsx_runtime24.jsx)(import_dsh_client_ui_primitives3.Tooltip, { label: tooltip, side: "top", delayMs: 200, disabled: dialog.open, children: /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("button", { ...dialog.triggerProps, type: "button", className: CodexStatsPills_default.pill, "aria-label": tooltip, children: [
      /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("svg", { viewBox: "0 0 16 16", width: "14", height: "14", "aria-hidden": "true", fill: "none", stroke: "currentColor", strokeWidth: "1.25", children: /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("path", { d: "M2 11.5V8m4 3.5v-7m4 7V7m4 4.5V3" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("span", { className: CodexStatsPills_default.label, children: caption })
    ] }) }),
    dialog.open && /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)(RelayAnchoredPanel, { dialog, label: label("nativeRateTitle"), className: CodexStatsPills_default.panel, children: [
      /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("div", { className: CodexStatsPills_default.title, children: label("nativeRateTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime24.jsxs)("dl", { className: CodexStatsPills_default.details, children: [
        /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("dt", { children: label("nativeRateModel") }),
        /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("dd", { children: current?.model ?? label("statsRateUnknown") }),
        /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("dt", { children: label("nativeRateOutput") }),
        /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("dd", { children: available ? value.outputTokens.toLocaleString() : label("statsRateUnknown") }),
        /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("dt", { children: label("nativeRateDuration") }),
        /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("dd", { children: available ? label("nativeRateSeconds", { seconds: value.durationMs / 1e3 }) : label("statsRateUnknown") }),
        /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("dt", { children: label("nativeRateTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("dd", { children: available ? `${rate} tok/s` : label("statsRateUnknown") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("p", { className: CodexStatsPills_default.note, children: label("nativeRatePurpose") }),
      !available && /* @__PURE__ */ (0, import_jsx_runtime24.jsx)("p", { className: CodexStatsPills_default.note, children: label(reason) })
    ] })
  ] });
}

// src/client/CodexStatsPills.tsx
var import_jsx_runtime25 = require("react/jsx-runtime");
function CodexStatsPills({
  stockComponent: Stock,
  royStatsDirectory: directory,
  royStatsLabel: label,
  ...stockProps
}) {
  const preset = stockProps.useProjection("agentPreset");
  const view = stockProps.useProjection(ROY_CODEX_PERFORMANCE_KEY);
  const tracker = (0, import_react23.useRef)(null);
  if (tracker.current === null) tracker.current = createCodexStatsSelectionTracker();
  const owner = {
    directory,
    sessionId: String(stockProps.sessionId),
    view,
    projectionSource: stockProps.useProjection,
    sessionSource: stockProps.useSession
  };
  const latestOwner = (0, import_react23.useRef)(owner);
  latestOwner.current = owner;
  const subscribe = (0, import_react23.useCallback)((listener) => directory.subscribe(() => {
    tracker.current.observe(directory.getSnapshot(), latestOwner.current);
    listener();
  }), [directory]);
  const snapshot = (0, import_react23.useCallback)(() => directory.getSnapshot(), [directory]);
  const state = (0, import_react23.useSyncExternalStore)(subscribe, snapshot, snapshot);
  tracker.current.observe(state, owner);
  const current = state.current;
  if (preset === "relay-codex" || preset == null && current?.provider === "relay-codex") return /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(
    SafeCodexStats,
    {
      stockComponent: Stock,
      stockProps,
      route: { provider: "relay-codex", model: "" },
      label,
      performance: view,
      legacyWire: false,
      native: true
    },
    String(stockProps.sessionId)
  );
  if (!isCodexStatsRoute(current)) return (0, import_react23.createElement)(Stock, stockProps);
  const performance = tracker.current.select(view, { sessionId: owner.sessionId, route: current });
  const legacyWire = typeof view === "object" && view !== null && "version" in view && view.version === 1;
  return /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(
    SafeCodexStats,
    {
      stockComponent: Stock,
      stockProps,
      route: current,
      label,
      performance,
      legacyWire
    },
    JSON.stringify([stockProps.sessionId, current.provider, current.model])
  );
}
function SafeCodexStats({ stockComponent: Stock, stockProps, route, label, performance, legacyWire, native = false }) {
  const projected = stockProps.useProjection("sessionStats");
  const usage = stockProps.useProjection("tokenUsage");
  const stats = (0, import_react23.useMemo)(() => projected === void 0 || projected === null ? void 0 : maskCodexSessionStats(projected, []), [projected]);
  const originalProjection = stockProps.useProjection;
  const useSafeProjection = (0, import_react23.useMemo)(() => function useSafeProjection2(key) {
    const value = originalProjection(key);
    return key === "sessionStats" ? stats : value;
  }, [originalProjection, stats]);
  const hasUsage = usage !== void 0 && usage !== null && ["uncachedInputTokens", "cacheReadTokens", "cacheWriteTokens", "outputTokens"].some((key) => typeof usage[key] === "number" && usage[key] > 0);
  const stockElement = (0, import_react23.createElement)(Stock, { ...stockProps, useProjection: useSafeProjection });
  if (!((stats?.steps ?? 0) > 0 || hasUsage)) return stockElement;
  return /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("div", { className: CodexStatsPills_default.root, "data-roy-codex-stats": "", children: [
    /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(LegacyStyles, { name: "CodexStatsPills" }),
    stockElement,
    native ? /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(
      NativeTurnRate,
      {
        sessionId: String(stockProps.sessionId),
        label,
        refreshKey: JSON.stringify([performance?.turn, performance?.step, performance?.statistical?.state, usage])
      }
    ) : /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(CodexRatePill, { route, label, performance, legacyWire })
  ] });
}
function CodexRatePill({ route, label, performance, legacyWire }) {
  const dialog = useRelayAnchoredDialog();
  const connection = label(route.provider === "relay-codex" ? "statsRateRelay" : "statsRateConnect");
  const scope = label("statsRateScope");
  const purpose = label("statsRateStatisticalPurpose");
  const coordinate = (value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0 ? String(value) : label("statsRateUnknown");
  const coordinates = label("statsRateCoordinates", {
    turn: coordinate(performance.turn),
    step: coordinate(performance.step)
  });
  const hasCurrentPosition = [performance.turn, performance.step].every((value) => typeof value === "number" && Number.isSafeInteger(value) && value >= 0);
  const statistical = performance.statistical;
  const statisticalAvailable = hasCurrentPosition && performance.version === 2 && statistical?.state === "available" && statistical.kind === "dsh-observed-output" && typeof statistical.outputTokens === "number" && Number.isSafeInteger(statistical.outputTokens) && statistical.outputTokens >= 0 && typeof statistical.observedDurationMs === "number" && Number.isSafeInteger(statistical.observedDurationMs) && statistical.observedDurationMs > 0 && typeof statistical.tokensPerSecond === "number" && Number.isFinite(statistical.tokensPerSecond) && statistical.tokensPerSecond >= 0 && statistical.tokensPerSecond === statistical.outputTokens / (statistical.observedDurationMs / 1e3);
  const statisticalRate2 = statisticalAvailable ? formatDshStatisticalRate(statistical.tokensPerSecond) : null;
  const statisticalReason = statistical?.state === "available" && !statisticalAvailable ? "missing-provenance" : statistical?.reason;
  const statisticalReasonKey = legacyWire && statisticalReason === "missing-provenance" ? "statsRateStatisticalLegacy" : codexReferenceReasonLocale(statisticalReason);
  const statisticalDetail = statisticalAvailable ? label("statsRateStatisticalSample", {
    tokens: statistical.outputTokens.toLocaleString(),
    seconds: statistical.observedDurationMs / 1e3
  }) : label(statisticalReasonKey);
  const caption = statisticalAvailable ? label("statsRateStatisticalCaption", { rate: statisticalRate2 }) : statisticalReason === "missing-first-token-time" ? label("statsRateStatisticalMissingFirst") : label("statsRateCaption");
  const reference = performance.reference;
  const available = hasCurrentPosition && reference.state === "available" && typeof reference.tokensPerSecond === "number" && Number.isFinite(reference.tokensPerSecond) && reference.tokensPerSecond >= 0 && typeof reference.tokens === "number" && Number.isSafeInteger(reference.tokens) && reference.tokens > 0 && typeof reference.durationMs === "number" && Number.isSafeInteger(reference.durationMs) && reference.durationMs > 0;
  const rate = available ? new Intl.NumberFormat(void 0, { maximumFractionDigits: 1 }).format(reference.tokensPerSecond) : null;
  const referenceReasonKey = codexReferenceReasonLocale(reference.state === "available" && !available ? "missing-provenance" : reference.reason);
  const referenceDetail = available ? label("statsRateReferenceSample", {
    tokens: reference.tokens.toLocaleString(),
    seconds: reference.durationMs / 1e3
  }) : label(referenceReasonKey);
  const coverage = hasCurrentPosition ? performance.coverage : void 0;
  const statisticalSummary = statisticalAvailable ? label("statsRateStatisticalValue", { rate: statisticalRate2 }) : statisticalDetail;
  const tooltip = `${connection} \xB7 ${route.model} \xB7 ${coordinates} \u2014 ${scope} \u2014 ${label("statsRateStatisticalTitle")}: ${statisticalSummary} \u2014 ${purpose}`;
  return /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("span", { ...dialog.anchorProps, className: CodexStatsPills_default.anchor, children: [
    /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(import_dsh_client_ui_primitives4.Tooltip, { label: tooltip, side: "top", delayMs: 200, disabled: dialog.open, children: /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("button", { ...dialog.triggerProps, type: "button", className: CodexStatsPills_default.pill, "aria-label": tooltip, children: [
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(
        "svg",
        {
          viewBox: "0 0 16 16",
          width: "14",
          height: "14",
          "aria-hidden": "true",
          fill: "none",
          stroke: "currentColor",
          strokeWidth: "1.25",
          strokeLinecap: "round",
          strokeLinejoin: "round",
          children: /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("path", { d: "M2 11.5V8m4 3.5v-7m4 7V7m4 4.5V3" })
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("span", { className: CodexStatsPills_default.label, children: caption })
    ] }) }),
    dialog.open && /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)(RelayAnchoredPanel, { dialog, label: label("statsRateTitle"), className: CodexStatsPills_default.panel, children: [
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("div", { className: CodexStatsPills_default.title, children: label("statsRateTitle") }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("p", { className: CodexStatsPills_default.scope, children: scope }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("dl", { className: CodexStatsPills_default.details, children: [
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dt", { children: label("statsRateConnection") }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dd", { children: connection }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dt", { children: label("statsRateModel") }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dd", { children: route.model }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dt", { children: label("statsRateTurnStep") }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dd", { children: coordinates }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dt", { children: label("statsRateStatisticalTitle") }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dd", { "data-roy-stats-statistical-value": "", children: statisticalAvailable ? label("statsRateStatisticalValue", { rate: statisticalRate2 }) : label("statsRateUnknown") }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dt", { children: label("statsRateReference") }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dd", { children: available ? label("statsRateReferenceValue", { rate }) : label("statsRateUnknown") }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dt", { children: label("statsRateDecode") }),
        /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("dd", { children: label("statsRateUnknown") })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("p", { className: CodexStatsPills_default.note, children: purpose }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(
        "p",
        {
          className: CodexStatsPills_default.note,
          "data-roy-stats-statistical-state": statisticalAvailable ? "available" : "unknown",
          "data-roy-stats-statistical-reason": statisticalAvailable ? void 0 : statisticalReasonKey,
          children: statisticalDetail
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("p", { className: CodexStatsPills_default.note, children: label("statsRateReferencePurpose") }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)(
        "p",
        {
          className: CodexStatsPills_default.note,
          "data-roy-stats-reference-state": available ? "available" : "unknown",
          "data-roy-stats-reference-reason": available ? void 0 : referenceReasonKey,
          children: referenceDetail
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsxs)("p", { className: CodexStatsPills_default.note, children: [
        label("statsRateCoverage"),
        ": ",
        label("statsRateCoverageValue", {
          matched: coordinate(coverage?.matchedSteps),
          timed: coordinate(coverage?.timedSteps),
          known: coordinate(coverage?.knownOutputSteps)
        })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("p", { className: CodexStatsPills_default.note, children: label("statsRateDecodeUnknown") }),
      /* @__PURE__ */ (0, import_jsx_runtime25.jsx)("p", { className: CodexStatsPills_default.note, children: label("statsRateHistoricalNotice") })
    ] })
  ] });
}

// src/client/install-codex-stats.mjs
var DOCK = "conversation.composer.dock";
var PRIORITY = -1;
function shippedStats(entry) {
  return entry.options?.id === "stats" && (entry.options.priority ?? 0) === 0 && (entry.options.order ?? 0) === 0 && entry.locale === "chat" && entry.component !== void 0 && typeof entry.inject === "function" && entry.store === void 0 && entry.children === void 0;
}
function installCodexStats(ctx) {
  return ctx.inject(["slots", "modelDirectories"], (scope) => {
    const slots = scope.slots;
    if (typeof slots.entries !== "function" || typeof slots.entriesOfSlot !== "function" || typeof slots.subscribe !== "function" || typeof slots.inject !== "function") {
      console.warn("DSH-Codex Relay statistics safety UI unavailable: public SlotRegistry inspection API is missing.");
      return;
    }
    const label = scope.locale.bind("relay.codex");
    return slots.inject(DOCK, () => {
      let captured, bridge, removeBridge;
      let retiredStock;
      let stopped = false, busy = false, again = false;
      const drop = () => {
        const remove = removeBridge;
        removeBridge = void 0;
        captured = void 0;
        bridge = void 0;
        remove?.();
      };
      const reconcileOnce = () => {
        const entries = slots.entries(DOCK);
        const occupants = entries.filter((entry) => entry.options?.id === "stats" && entry.component !== bridge);
        const stock = occupants.find(shippedStats);
        const competing = occupants.some((entry) => entry !== stock && (entry.options.priority ?? 0) <= 0);
        if (captured && (stock !== captured || competing)) drop();
        if (!stock || competing || stock === retiredStock) return;
        if (captured) {
          const winner2 = slots.entriesOfSlot(DOCK).find((entry) => entry.options.id === "stats");
          if (winner2?.component !== bridge) {
            retiredStock = captured;
            drop();
          }
          return;
        }
        const winner = slots.entriesOfSlot(DOCK).find((entry) => entry.options.id === "stats");
        if (winner !== stock) return;
        const Stock = stock.component;
        const Bridge = (props) => (0, import_react24.createElement)(CodexStatsPills, { ...props, stockComponent: Stock });
        const remove = slots.register({
          name: DOCK,
          id: "stats",
          order: 0,
          priority: PRIORITY,
          locale: stock.locale,
          inject: (...args) => ({
            ...stock.inject(...args),
            royStatsDirectory: scope.modelDirectories.directoryFor(args[0]).store,
            royStatsLabel: label
          })
        }, Bridge);
        captured = stock;
        bridge = Bridge;
        removeBridge = remove;
      };
      const reconcile = () => {
        if (stopped) return;
        if (busy) {
          again = true;
          return;
        }
        busy = true;
        try {
          do {
            again = false;
            reconcileOnce();
          } while (again && !stopped);
        } finally {
          busy = false;
        }
      };
      const unsubscribe = slots.subscribe(DOCK, reconcile);
      try {
        reconcile();
      } catch (error) {
        unsubscribe();
        drop();
        throw error;
      }
      return () => {
        if (stopped) return;
        stopped = true;
        unsubscribe();
        drop();
      };
    });
  });
}

// src/client/codex-card-controller.ts
var import_dsh_client_store = require("@deepseek-ai/dsh-client-store");
var CODEX_SETTINGS_NAMESPACE = "relay-codex-host";
function isApi(profile) {
  return !!profile?.wslCodexHome.endsWith("/.codex-relay-api");
}
function modeTargets(settings, profiles, active) {
  const apiSelected = isApi(active);
  const available = profiles.filter(isApi);
  const remembered = available.find((profile) => profile.id === settings?.wslApiProfileId);
  const subscription = profiles.find((profile) => !isApi(profile) && profile.id === settings?.wslSubscriptionProfileId);
  return {
    apiSelected,
    apiProfileId: (apiSelected ? active : remembered ?? (available.length === 1 ? available[0] : null))?.id ?? "",
    subscriptionProfileId: (apiSelected ? subscription : active)?.id ?? ""
  };
}
function selectionOps(state, target) {
  const op = (key, value) => ({ op: "set", path: [key], value });
  const ops = [op("wslActiveAccountProfileId", target?.id ?? "")];
  if (isApi(target) || state.apiSelected) {
    const apiId = isApi(target) ? target.id : state.activeProfileId;
    const subId = isApi(target) ? state.subscriptionProfileId : target?.id ?? "";
    ops.push(op("wslSubscriptionProfileId", subId === apiId ? "" : subId), op("wslApiProfileId", apiId));
  }
  return ops;
}
var commandOf = (value) => value?.codexCommand?.trim().toLowerCase() || "wsl";
var WSL_FIELDS = ["wslDistribution", "wslCodexExecutable", "wslCodexHome", "wslDefaultCwd"];
var CONTEXT_FIELDS = ["contextWindow", "autoCompactTokenLimit", "autoCompactScope"];
var CLI_FIELDS = ["model", "effort", "serviceTier"];
var MAX_ACCOUNT_PROFILES = 12;
var CLI_URL = "/api/relay/codex/cli-settings";
var CLI_RPC_CHANNEL = "/relay-codex-cli";
var UNINJECTED_ACCOUNT_RPC = {
  call: async () => ({ ok: false, error: { code: "unavailable", message: "Account service unavailable" } })
};
var CLI_SAFE_ERROR_CODES = /* @__PURE__ */ new Set([
  "CODEX_CLI_FORBIDDEN",
  "CODEX_CLI_INPUT_INVALID",
  "CODEX_CLI_UNAVAILABLE",
  "CODEX_CLI_WSL_REQUIRED",
  "CODEX_CLI_WRITE_BUSY",
  "CODEX_CLI_WRITE_FAILED",
  "CODEX_CLI_OVERRIDDEN",
  "CODEX_CLI_RUNTIME_CHANGED",
  "CODEX_CLI_MODELS_ACCOUNT_REQUIRED",
  "CODEX_CLI_MODELS_STALE",
  "CODEX_CLI_MODELS_UNAVAILABLE",
  "CODEX_CLI_MODELS_MALFORMED",
  "CODEX_CLI_MODELS_CURSOR_REPEATED",
  "CODEX_CLI_MODELS_PAGE_LIMIT",
  "CODEX_CLI_RPC_FAILED",
  "CODEX_CLI_HTTP_FAILED",
  "CODEX_CLI_RESPONSE_INVALID",
  "CODEX_CLI_API_NETWORK",
  "CODEX_CLI_API_HTTP",
  "CODEX_CLI_API_DENIED",
  "CODEX_CLI_API_LIMIT",
  "CODEX_CLI_API_PROFILE",
  "CODEX_CLI_API_PROXY",
  "CODEX_CLI_API_INVALID"
]);
function cliRequestFailure(code, fallback) {
  return Object.assign(new Error("Codex CLI request failed"), {
    code: typeof code === "string" && CLI_SAFE_ERROR_CODES.has(code) ? code : fallback
  });
}
var CodexCardController = class {
  constructor(scope, request = (...args) => fetch(...args), accountRpc = UNINJECTED_ACCOUNT_RPC) {
    this.scope = scope;
    this.request = request;
    this.accountRpc = accountRpc;
    this.profileFingerprint = this.getProfileFingerprint();
    this.effectiveRuntimeFingerprint = this.getEffectiveRuntimeFingerprint();
    this.store = (0, import_dsh_client_store.createSnapshotStore)(this.snapshot());
    this.unsubscribe = scope.subscribe(() => {
      const fingerprint = this.getProfileFingerprint();
      if (fingerprint !== this.profileFingerprint) {
        const effective = this.getEffectiveRuntimeFingerprint();
        if (effective === this.effectiveRuntimeFingerprint) this.transitionStartedAt = 0;
        const prior = JSON.parse(this.profileFingerprint);
        const next = this.runtimeTarget();
        const networkOnly = prior.id === next.id && prior.command === next.command && JSON.stringify(prior.fields) === JSON.stringify(next.fields);
        this.effectiveRuntimeFingerprint = effective;
        this.profileFingerprint = fingerprint;
        this.invalidateRuntime(networkOnly);
      }
      if (scope.getSnapshot().status !== "ready") this.invalidateRuntime(true);
      this.publish();
      if (this.cliRequested && !this.saving && !this.profilesSaving) this.checkRuntime();
    });
  }
  wslDraft = {};
  resetDraft = false;
  saving = false;
  saveFailure = null;
  profilesSaving = false;
  profileActiveChanging = false;
  profileFailure = null;
  cli = null;
  cliDraft = {};
  contextDraft = {};
  modelsRefreshing = false;
  modelsRefreshStatus = "idle";
  cliLoading = false;
  cliSaving = false;
  cliFailed = false;
  cliRequestError = null;
  cliGeneration = 0;
  profileFingerprint;
  effectiveRuntimeFingerprint;
  acknowledgedFingerprint = null;
  acknowledgedRuntime = null;
  networkDraft = {};
  networkApplied = null;
  networkPending = false;
  networkBusy = null;
  networkSaving = false;
  networkError = null;
  networkResults = [];
  networkEvidence = null;
  networkGeneration = 0;
  networkAbort = null;
  appliedProfileId = "";
  runtimeChecking = false;
  runtimeFailed = false;
  runtimeGeneration = 0;
  transitionStartedAt = 0;
  runtimeTimer;
  loginPending = false;
  cliRequested = false;
  disposed = false;
  unsubscribe;
  store;
  /** Shared ConfigForm is provider-owned: dispose only our observers and reads. */
  dispose() {
    this.disposed = true;
    this.unsubscribe();
    this.runtimeGeneration++;
    this.cliGeneration++;
    this.cancelNetwork();
    clearTimeout(this.runtimeTimer);
  }
  invalidateRuntime(preserveDrafts = false) {
    this.clearNetworkEvidence();
    this.networkPending = false;
    this.modelsRefreshing = false;
    this.modelsRefreshStatus = "idle";
    this.cliRequestError = null;
    this.runtimeGeneration++;
    clearTimeout(this.runtimeTimer);
    this.runtimeTimer = void 0;
    this.runtimeChecking = false;
    this.runtimeFailed = false;
    this.acknowledgedFingerprint = null;
    this.acknowledgedRuntime = null;
    this.appliedProfileId = "";
    if (preserveDrafts) {
      this.cliGeneration++;
      this.cliLoading = false;
      this.cliFailed = false;
    } else this.resetCli();
  }
  snapshot() {
    const host = this.scope.getSnapshot();
    const wslSelected = commandOf(host.value) === "wsl";
    const user = host.user && typeof host.user === "object" ? host.user : null;
    const base = host.base && typeof host.base === "object" ? host.base : {};
    const wsl = Object.fromEntries(WSL_FIELDS.map((field) => [
      field,
      this.resetDraft ? base[field] ?? "" : this.wslDraft[field] ?? host.value?.[field] ?? ""
    ]));
    const profiles = normalizeProfiles(host.value?.wslAccountProfiles);
    const requestedActiveId = normalizeProfileId(host.value?.wslActiveAccountProfileId);
    const activeProfile = profiles.find((profile) => profile.id === requestedActiveId) ?? null;
    const activeProfileId = activeProfile?.id ?? "";
    const cliValues = Object.fromEntries(CLI_FIELDS.map((field) => [
      field,
      this.cliDraft[field] ?? this.cli?.config[field] ?? ""
    ]));
    const contextValues = Object.fromEntries(CONTEXT_FIELDS.map((field) => [
      field,
      this.contextDraft[field] ?? String(this.cli?.config[field] ?? "")
    ]));
    const contextWindow = parseTokenCount(contextValues.contextWindow);
    const autoCompactTokenLimit = parseTokenCount(contextValues.autoCompactTokenLimit);
    const autoCompactScope = parseScope(contextValues.autoCompactScope);
    const contextInvalid = contextWindow === void 0 || autoCompactTokenLimit === void 0 || autoCompactScope === void 0 || contextWindow !== null && autoCompactTokenLimit !== null && autoCompactTokenLimit >= contextWindow;
    const model = this.cli?.models.find((item2) => item2.id === cliValues.model);
    const cliDirty = Object.keys(this.cliDraft).length > 0 || Object.keys(this.contextDraft).length > 0;
    const cliInvalid = contextInvalid || Boolean(cliValues.model) && !model || Boolean(cliValues.effort) && !model?.reasoningEfforts.includes(cliValues.effort) || Boolean(cliValues.serviceTier) && cliValues.serviceTier !== "default" && !model?.serviceTiers.some((tier) => tier.id === cliValues.serviceTier) || this.cliDraft.serviceTier !== void 0 && !["default", "priority"].includes(this.cliDraft.serviceTier);
    const dirty = !activeProfile && !wslSelected || this.resetDraft || Object.keys(this.wslDraft).length > 0;
    const savedNetwork = networkSelection(host.value?.wslProxyMode, host.value?.wslProxyUrl);
    const mode = this.networkDraft.mode ?? savedNetwork?.mode ?? "inherit";
    const url = this.networkDraft.url ?? host.value?.wslProxyUrl ?? DEFAULT_PROXY_URL;
    const canonicalUrl = normalizeProxyUrl(url);
    const networkDirty = mode !== savedNetwork?.mode || (canonicalUrl ?? url) !== (normalizeProxyUrl(host.value?.wslProxyUrl ?? DEFAULT_PROXY_URL) ?? host.value?.wslProxyUrl);
    const runtimeApplied = host.status === "ready" && this.acknowledgedFingerprint === this.profileFingerprint;
    const networkEnabled = host.status === "ready" && host.writable && runtimeApplied && this.acknowledgedRuntime?.changedAt !== null && Boolean(this.acknowledgedRuntime) && !this.networkPending && !this.loginPending && !this.saving && !this.profilesSaving && !this.cliSaving && !this.networkSaving && !this.profileActiveChanging;
    const networkTested = canonicalUrl !== null && this.hasNetworkEvidence(canonicalUrl);
    return {
      ...wsl,
      available: host.status === "ready",
      settingsStatus: host.status,
      writable: host.writable,
      dirty,
      invalid: !validDistribution2(wsl.wslDistribution) || !validLinuxPath(wsl.wslCodexExecutable) || !validLinuxPath(wsl.wslCodexHome) || !validLinuxPath(wsl.wslDefaultCwd),
      saving: this.saving,
      failed: !!this.saveFailure,
      saveFailure: this.saveFailure,
      wslSelected,
      overridden: Boolean(user && WSL_FIELDS.some((field) => Object.prototype.hasOwnProperty.call(user, field))),
      profiles,
      activeProfileId,
      activeProfile,
      ...modeTargets(host.value, profiles, activeProfile),
      profilesSaving: this.profilesSaving,
      profileActiveChanging: this.profileActiveChanging,
      runtimeApplied,
      runtimeIdentity: this.acknowledgedRuntime ? JSON.stringify(this.acknowledgedRuntime) : null,
      runtimeChecking: this.runtimeChecking,
      runtimeFailed: this.runtimeFailed,
      appliedProfileId: this.appliedProfileId,
      loginPending: this.loginPending,
      profilesFailed: !!this.profileFailure,
      switchBusy: this.profileFailure === "authSwitchBusy",
      profileFailure: this.profileFailure,
      profileMutationsDisabled: !host.writable || this.saving || this.profilesSaving || this.cliSaving || this.networkSaving || dirty || cliDirty || this.loginPending || this.modelsRefreshing,
      cli: this.cli,
      cliValues,
      contextValues,
      contextInvalid,
      cliLoading: this.cliLoading,
      cliSaving: this.cliSaving,
      cliFailed: this.cliFailed,
      cliRequestError: this.cliRequestError,
      cliDirty,
      cliInvalid,
      modelsRefreshing: this.modelsRefreshing,
      modelsRefreshStatus: this.modelsRefreshStatus,
      modelsRefreshSource: this.modelsRefreshStatus === "ready" || this.modelsRefreshStatus === "empty" ? this.cli?.catalogRefresh : void 0,
      modelsRefreshErrorCode: this.modelsRefreshStatus === "failed" && this.cliRequestError?.operation === "refreshModels" ? this.cliRequestError.code : null,
      network: {
        mode,
        url,
        saved: savedNetwork,
        applied: this.networkApplied,
        pending: this.networkPending,
        dirty: networkDirty,
        invalid: canonicalUrl === null,
        enabled: networkEnabled,
        busy: this.networkBusy,
        saving: this.networkSaving,
        error: this.networkError,
        results: this.networkResults,
        canSave: networkEnabled && networkDirty && canonicalUrl !== null && !this.networkBusy && (mode !== "proxy" || networkTested)
      }
    };
  }
  publish() {
    if (!this.disposed) this.store.set(this.snapshot());
  }
  setLoginPending(pending) {
    if (this.disposed || this.loginPending === pending) return;
    this.loginPending = pending;
    if (pending) {
      this.clearNetworkEvidence();
      if (this.cli?.apiProfile) {
        this.cli = { ...this.cli, models: [], apiCatalog: void 0, catalogRefresh: void 0 };
        this.modelsRefreshStatus = "idle";
      }
    }
    if (pending && this.modelsRefreshing) {
      this.cliGeneration++;
      this.modelsRefreshing = false;
      this.modelsRefreshStatus = "idle";
    }
    this.publish();
  }
  async assertSwitchSafe() {
    const result = await callAccountRpc(this.accountRpc, "switchStatus", {});
    if (!result || typeof result !== "object" || !("canSwitch" in result) || typeof result.canSwitch !== "boolean") {
      throw new AccountFailure("authStatusInvalid");
    }
    if (!result.canSwitch || this.loginPending) throw new AccountFailure("authSwitchBusy");
  }
  /** Never change a state domain while the Host still owns an official login. */
  async assertNoPendingLogin() {
    if (this.loginPending) throw new AccountFailure("authSwitchBusy");
    const data = await callAccountRpc(this.accountRpc, "status", {});
    if (this.loginPending || data && typeof data === "object" && ("accountBusy" in data && data.accountBusy === true || "state" in data && data.state === "pending")) {
      throw new AccountFailure("authSwitchBusy");
    }
    if (!data || typeof data !== "object" || Array.isArray(data) || "accountBusy" in data && data.accountBusy !== false || !("pending" in data) || data.pending !== null || !("available" in data) || typeof data.available !== "boolean" || !("state" in data) || typeof data.state !== "string" || !["idle", "signedIn", "failed", "canceled"].includes(data.state) || this.loginPending) {
      throw new AccountFailure("authStatusInvalid");
    }
  }
  async mutate(ops, revision) {
    if (this.disposed || this.loginPending || !await this.scope.mutate(ops, revision)) throw new Error("Settings write not accepted");
    const resolved = this.scope.getSnapshot().value;
    for (const op of ops) {
      if (op.op === "set" && ["wslActiveAccountProfileId", "wslSubscriptionProfileId", "wslApiProfileId"].includes(String(op.path[0])) && (resolved?.[op.path[0]] ?? "") !== op.value) throw new Error("Profile override not applied");
    }
  }
  editWsl(field, value) {
    if (this.saving || this.profilesSaving) return;
    if (this.resetDraft) {
      const state = this.snapshot();
      this.wslDraft = Object.fromEntries(WSL_FIELDS.map((key) => [key, state[key]]));
    }
    this.saveFailure = null;
    this.resetDraft = false;
    this.wslDraft[field] = value;
    this.publish();
  }
  reset() {
    if (this.saving || this.profilesSaving) return;
    this.saveFailure = null;
    this.wslDraft = {};
    this.resetDraft = true;
    this.publish();
  }
  discard() {
    if (this.saving || this.profilesSaving) return;
    this.saveFailure = null;
    this.wslDraft = {};
    this.resetDraft = false;
    this.publish();
  }
  save() {
    const state = this.snapshot();
    if (this.disposed || this.loginPending || this.saving || this.profilesSaving || this.cliSaving || this.networkSaving || state.cliDirty || !state.available || !state.writable || state.invalid || !state.dirty) return;
    this.saving = true;
    this.beginTransition(state.activeProfile ?? state);
    this.saveFailure = null;
    this.publish();
    void (async () => {
      try {
        await this.assertNoPendingLogin();
        await this.mutate([
          ...WSL_FIELDS.map((field) => this.resetDraft ? { op: "unset", path: [field] } : { op: "set", path: [field], value: state[field].trim() }),
          { op: "set", path: ["codexCommand"], value: "wsl" }
        ]);
        this.wslDraft = {};
        this.resetDraft = false;
        this.invalidateRuntime();
      } catch (error) {
        this.saveFailure = error instanceof AccountFailure ? error.key : "runtimeSaveFailed";
      } finally {
        this.saving = false;
        this.publish();
        if (!this.saveFailure && this.cliRequested) this.checkRuntime();
      }
    })();
  }
  async saveProfile(profile, activate) {
    if (this.disposed) return { ok: false, error: "disposed" };
    const state = this.snapshot();
    if (!this.canMutateProfiles(state)) return { ok: false, error: "blocked" };
    const candidate = normalizeProfile({
      ...profile,
      id: profile.id === void 0 ? createProfileId(profile.name, state.profiles) : profile.id
    });
    if (!candidate || !isValidProfile(candidate)) return { ok: false, error: "invalid" };
    const existingIndex = state.profiles.findIndex((item2) => item2.id === candidate.id);
    if (existingIndex < 0 && state.profiles.length >= MAX_ACCOUNT_PROFILES) return { ok: false, error: "limit" };
    const others = state.profiles.filter((item2) => item2.id !== candidate.id);
    if (others.some((item2) => item2.name.toLowerCase() === candidate.name.toLowerCase())) {
      return { ok: false, error: "duplicate-name" };
    }
    if (others.some((item2) => item2.wslDistribution.toLowerCase() === candidate.wslDistribution.toLowerCase() && item2.wslCodexHome.toLowerCase() === candidate.wslCodexHome.toLowerCase())) {
      return { ok: false, error: "duplicate-location" };
    }
    const next = existingIndex < 0 ? [...state.profiles, candidate] : state.profiles.map((item2) => item2.id === candidate.id ? candidate : item2);
    const profileChangesActive = activate && state.activeProfileId !== candidate.id || state.activeProfileId === candidate.id && WSL_FIELDS.some((field) => state.activeProfile?.[field] !== candidate[field]);
    const revision = this.scope.getSnapshot().revision;
    this.profilesSaving = true;
    if (profileChangesActive) this.beginTransition(candidate);
    this.profileActiveChanging = profileChangesActive;
    this.profileFailure = null;
    this.publish();
    let reloadCli = false;
    try {
      if (profileChangesActive) await this.assertSwitchSafe();
      const operations = [
        { op: "set", path: ["wslAccountProfiles"], value: serializeProfiles(next) }
      ];
      if (activate || profileChangesActive) operations.push(...selectionOps(state, candidate));
      await this.mutate(operations, revision);
      if (this.disposed) return { ok: false, error: "disposed" };
      if (profileChangesActive) {
        this.invalidateRuntime();
        reloadCli = this.cliRequested;
      }
      return { ok: true, id: candidate.id };
    } catch (error) {
      if (this.disposed) return { ok: false, error: "disposed" };
      this.profileFailure = error instanceof AccountFailure ? error.key : "runtimeSaveFailed";
      return { ok: false, error: "save-failed" };
    } finally {
      this.profilesSaving = false;
      this.profileActiveChanging = false;
      this.publish();
      if (reloadCli) this.loadCli();
    }
  }
  activateProfile(id2) {
    const state = this.snapshot();
    if (!this.canMutateProfiles(state)) return;
    const profileId = normalizeProfileId(id2);
    const selected = state.profiles.find((profile) => profile.id === profileId);
    if (id2 !== "" && (!profileId || !selected) || profileId === state.activeProfileId) return;
    const revision = this.scope.getSnapshot().revision;
    this.profilesSaving = true;
    const legacy = this.scope.getSnapshot().value;
    if (selected) this.beginTransition(selected);
    else this.beginTransition(legacy ?? {}, commandOf(legacy));
    this.profileActiveChanging = true;
    this.profileFailure = null;
    this.publish();
    void (async () => {
      let reloadCli = false;
      try {
        await this.assertSwitchSafe();
        await this.mutate(selectionOps(state, selected), revision);
        this.invalidateRuntime();
        reloadCli = this.cliRequested;
      } catch (error) {
        this.profileFailure = error instanceof AccountFailure ? error.key : "runtimeSaveFailed";
      } finally {
        this.profilesSaving = false;
        this.profileActiveChanging = false;
        this.publish();
        if (reloadCli) this.loadCli();
      }
    })();
  }
  removeProfile(id2) {
    const state = this.snapshot();
    if (!this.canMutateProfiles(state)) return;
    const profileId = normalizeProfileId(id2);
    if (!profileId || !state.profiles.some((profile) => profile.id === profileId)) return;
    const wasActive = state.activeProfileId === profileId;
    const next = state.profiles.filter((profile) => profile.id !== profileId);
    const revision = this.scope.getSnapshot().revision;
    this.profilesSaving = true;
    if (wasActive) {
      const legacy = this.scope.getSnapshot().value;
      this.beginTransition(legacy ?? {}, commandOf(legacy));
    }
    this.profileActiveChanging = wasActive;
    this.profileFailure = null;
    this.publish();
    void (async () => {
      try {
        const operations = [
          { op: "set", path: ["wslAccountProfiles"], value: serializeProfiles(next) }
        ];
        if (wasActive) {
          await this.assertSwitchSafe();
          operations.push(...selectionOps(state));
        }
        const settings = this.scope.getSnapshot().value;
        for (const key of ["wslSubscriptionProfileId", "wslApiProfileId"]) {
          const existing = operations.find((op) => op.path[0] === key);
          if (existing?.value === profileId) existing.value = "";
          else if (!existing && settings?.[key] === profileId) operations.push({ op: "set", path: [key], value: "" });
        }
        await this.mutate(operations, revision);
        if (wasActive) this.invalidateRuntime();
      } catch (error) {
        this.profileFailure = error instanceof AccountFailure ? error.key : "runtimeSaveFailed";
      } finally {
        this.profilesSaving = false;
        this.profileActiveChanging = false;
        this.publish();
        if (wasActive && !this.profileFailure && this.cliRequested) this.checkRuntime();
      }
    })();
  }
  canMutateProfiles(state) {
    return state.available && state.writable && !state.profileMutationsDisabled;
  }
  runtimeTarget() {
    const value = this.scope.getSnapshot().value;
    const activeId = normalizeProfileId(value?.wslActiveAccountProfileId);
    const active = normalizeProfiles(value?.wslAccountProfiles).find((profile) => profile.id === activeId);
    const fields = Object.fromEntries(WSL_FIELDS.map((field) => [field, (active?.[field] ?? value?.[field] ?? "").trim()]));
    return {
      id: activeId,
      fields,
      command: active ? "wsl" : commandOf(value),
      network: networkSelection(value?.wslProxyMode, value?.wslProxyUrl),
      proxyUrl: normalizeProxyUrl(value?.wslProxyUrl ?? DEFAULT_PROXY_URL)
    };
  }
  getProfileFingerprint() {
    return JSON.stringify(this.runtimeTarget());
  }
  getEffectiveRuntimeFingerprint() {
    const { fields, command, network, proxyUrl } = this.runtimeTarget();
    return JSON.stringify({ fields, command, network, proxyUrl });
  }
  beginTransition(target, command = "wsl") {
    const fields = Object.fromEntries(WSL_FIELDS.map((field) => [field, (target[field] ?? "").trim()]));
    this.transitionStartedAt = JSON.stringify({ fields, command, network: this.runtimeTarget().network, proxyUrl: this.runtimeTarget().proxyUrl }) === this.effectiveRuntimeFingerprint ? 0 : Date.now();
  }
  /** Closing the card stops polling, but keeps explicit user drafts and accepted values. */
  pauseRuntimeChecks() {
    this.cliRequested = false;
    this.profileFailure = null;
    this.clearNetworkEvidence();
    this.runtimeGeneration++;
    clearTimeout(this.runtimeTimer);
    this.runtimeTimer = void 0;
    this.runtimeChecking = false;
    this.publish();
  }
  /** A saved selection is not an applied state domain. Read only status until it is. */
  checkRuntime() {
    const state = this.snapshot();
    if (this.disposed || this.runtimeChecking || this.saving || this.profilesSaving || this.networkSaving || !state.available) return;
    if (state.runtimeApplied) return;
    const target = this.runtimeTarget();
    if (target.command !== "wsl" || target.id && !state.activeProfile) return;
    clearTimeout(this.runtimeTimer);
    const generation = ++this.runtimeGeneration;
    const fingerprint = this.profileFingerprint;
    this.runtimeChecking = true;
    this.runtimeFailed = false;
    this.publish();
    void this.request("/api/relay/codex/status", {
      method: "GET",
      cache: "no-store",
      headers: { accept: "application/json" }
    }).then(async (response) => {
      if (!response.ok) throw new Error("Runtime unavailable");
      const data = await response.json();
      if (this.disposed || generation !== this.runtimeGeneration) return;
      if (!data || typeof data !== "object" || !("state" in data) || typeof data.state !== "string") {
        throw new Error("Invalid runtime status");
      }
      if (["connection-failed", "unavailable", "rebind-required"].includes(data.state) || "selectionFailed" in data && data.selectionFailed === true) {
        this.runtimeFailed = true;
        return;
      }
      this.networkPending = "selectionPending" in data && data.selectionPending === true || "runtimePending" in data && data.runtimePending === true || "selectionApplied" in data && data.selectionApplied === false;
      const publicNetwork = readRuntimeNetwork(data);
      if (publicNetwork) this.networkApplied = publicNetwork;
      if (!matchesRuntime(data, target.fields, this.transitionStartedAt, target.network, target.proxyUrl)) return;
      const runtime = data.runtime;
      if (state.apiSelected) {
        const selection = data.selection;
        if (selection?.apiKeyProfileId !== target.id || runtime.codexHome !== target.fields.wslCodexHome) return;
      }
      this.acknowledgedRuntime = {
        distribution: runtime.distribution.toLowerCase(),
        codexHome: normalizeLinuxPath(runtime.codexHome),
        executable: normalizeLinuxPath(runtime.path),
        originalSelection: Object.prototype.hasOwnProperty.call(data, "selection"),
        changedAt: "changedAt" in data && typeof data.changedAt === "number" && Number.isSafeInteger(data.changedAt) && data.changedAt >= 0 ? data.changedAt : null
      };
      this.acknowledgedFingerprint = fingerprint;
      this.appliedProfileId = target.id;
    }).catch(() => {
      if (generation === this.runtimeGeneration) this.runtimeFailed = true;
    }).finally(() => {
      if (this.disposed || generation !== this.runtimeGeneration) return;
      this.runtimeChecking = false;
      this.publish();
      if (this.snapshot().runtimeApplied) {
        if (this.cliRequested) this.loadCli();
      } else if (this.cliRequested) {
        this.runtimeTimer = setTimeout(() => this.checkRuntime(), 1500);
      }
    });
  }
  resetCli() {
    this.cliGeneration++;
    this.cli = null;
    this.cliDraft = {};
    this.contextDraft = {};
    this.cliLoading = false;
    this.cliFailed = false;
  }
  refreshModels() {
    const state = this.snapshot();
    if (this.disposed || !state.runtimeApplied || state.loginPending || state.dirty || this.saving || this.profilesSaving || this.networkSaving || this.cliLoading || this.cliSaving || this.modelsRefreshing) return;
    const generation = ++this.cliGeneration;
    this.modelsRefreshing = true;
    this.modelsRefreshStatus = "idle";
    this.cliRequestError = null;
    this.publish();
    void this.fetchCli("refreshModels", {}, generation).then((value) => {
      if (generation !== this.cliGeneration || this.disposed) return;
      if (!value) throw new Error("Catalog unavailable");
      this.cli = this.cli ? { ...value, config: this.cli.config } : value;
      this.cliFailed = false;
      this.modelsRefreshStatus = value.models.length ? "ready" : "empty";
    }).catch((error) => {
      if (generation === this.cliGeneration && !this.disposed) {
        this.modelsRefreshStatus = "failed";
        this.recordCliRequestError("refreshModels", error);
      }
    }).finally(() => {
      if (generation === this.cliGeneration && !this.disposed) {
        this.modelsRefreshing = false;
        this.publish();
      }
    });
  }
  loadCli() {
    if (this.disposed) return;
    this.cliRequested = true;
    const state = this.snapshot();
    if (state.activeProfileId && (!state.activeProfile || state.profilesSaving)) return;
    if (!state.runtimeApplied) {
      this.checkRuntime();
      return;
    }
    if (this.modelsRefreshing || this.cliLoading || this.cliSaving || this.saving || this.profilesSaving || this.networkSaving || Object.keys(this.cliDraft).length || Object.keys(this.contextDraft).length) return;
    const generation = ++this.cliGeneration;
    this.cliLoading = true;
    this.modelsRefreshStatus = "idle";
    this.cliFailed = false;
    this.cliRequestError = null;
    this.publish();
    void this.fetchCli("read", {}, generation).then((value) => {
      if (generation === this.cliGeneration) this.cli = value;
    }).catch((error) => {
      if (generation === this.cliGeneration) {
        this.cli = null;
        this.cliFailed = true;
        this.recordCliRequestError("read", error);
      }
    }).finally(() => {
      if (generation === this.cliGeneration) {
        this.cliLoading = false;
        this.publish();
      }
    });
  }
  editCli(field, value) {
    if (this.cliSaving || this.cliLoading || !this.cli) return;
    this.cliFailed = false;
    if (value === (this.cli.config[field] ?? "")) delete this.cliDraft[field];
    else this.cliDraft[field] = value;
    this.publish();
  }
  editContext(field, value) {
    if (this.cliSaving || this.cliLoading || !this.cli) return;
    this.cliFailed = false;
    const parsed = field === "autoCompactScope" ? parseScope(value) : parseTokenCount(value);
    if (parsed !== void 0 && parsed === this.cli.config[field]) delete this.contextDraft[field];
    else this.contextDraft[field] = value;
    this.publish();
  }
  discardCli() {
    if (this.cliSaving) return;
    this.cliDraft = {};
    this.contextDraft = {};
    this.cliFailed = false;
    this.publish();
  }
  saveCli() {
    const state = this.snapshot();
    if (this.disposed || !state.runtimeApplied || !state.writable || !state.available || !state.wslSelected && !state.activeProfile || state.dirty || this.saving || this.profilesSaving || this.modelsRefreshing || this.cliLoading || this.cliSaving || this.networkSaving || !this.cli || !state.cliDirty || state.cliInvalid || state.activeProfileId && !state.activeProfile) return;
    const changes = { ...this.cliDraft };
    if (changes.effort === "") changes.effort = null;
    for (const field of CONTEXT_FIELDS) {
      if (this.contextDraft[field] === void 0) continue;
      const parsed = field === "autoCompactScope" ? parseScope(state.contextValues[field]) : parseTokenCount(state.contextValues[field]);
      if (parsed === void 0) return;
      changes[field] = parsed;
    }
    const generation = ++this.cliGeneration;
    this.cliSaving = true;
    this.cliFailed = false;
    this.cliRequestError = null;
    this.publish();
    void this.fetchCli("write", changes, generation).then((value) => {
      if (!value) throw new Error("Unavailable");
      if (generation === this.cliGeneration) {
        this.cli = value;
        this.cliDraft = {};
        this.contextDraft = {};
      }
    }).catch((error) => {
      if (generation === this.cliGeneration) {
        this.cliFailed = true;
        this.recordCliRequestError("write", error);
      }
    }).finally(() => {
      this.cliSaving = false;
      this.publish();
    });
  }
  recordCliRequestError(operation, error) {
    const code = error && typeof error === "object" && "code" in error ? error.code : void 0;
    this.cliRequestError = { operation, code: cliRequestFailure(code, "CODEX_CLI_RESPONSE_INVALID").code };
  }
  async fetchCli(method, payload, generation) {
    let data;
    if (this.accountRpc !== UNINJECTED_ACCOUNT_RPC) {
      let reply;
      try {
        reply = await this.accountRpc.call(CLI_RPC_CHANNEL, method, payload);
      } catch {
        throw cliRequestFailure(void 0, "CODEX_CLI_RPC_FAILED");
      }
      if (!reply || typeof reply !== "object" || !("ok" in reply)) throw cliRequestFailure(void 0, "CODEX_CLI_RESPONSE_INVALID");
      if (reply.ok !== true) {
        const error = "error" in reply ? reply.error : null;
        throw cliRequestFailure(error && typeof error === "object" && "code" in error ? error.code : void 0, "CODEX_CLI_RPC_FAILED");
      }
      if (!("value" in reply)) throw cliRequestFailure(void 0, "CODEX_CLI_RESPONSE_INVALID");
      data = reply.value;
    } else {
      try {
        const response = await this.request(CLI_URL, { cache: "no-store", ...method === "read" ? {} : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(method === "refreshModels" ? { action: "refreshModels" } : payload)
        } });
        data = await response.json();
        if (!response.ok) throw cliRequestFailure(data && typeof data === "object" && "code" in data ? data.code : void 0, "CODEX_CLI_HTTP_FAILED");
      } catch (error) {
        const code = error && typeof error === "object" && "code" in error ? error.code : void 0;
        throw cliRequestFailure(code, "CODEX_CLI_HTTP_FAILED");
      }
    }
    if (this.disposed || generation !== this.cliGeneration) return null;
    if (!data || typeof data !== "object" || !("available" in data)) throw new Error("Invalid response");
    if (data.available === false) return null;
    if (data.available !== true || !("config" in data) || !("models" in data) || !Array.isArray(data.models)) throw new Error("Invalid response");
    const config = data.config;
    if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("Invalid response");
    const values = config;
    if (!CLI_FIELDS.every((key) => values[key] === null || typeof values[key] === "string") || !["contextWindow", "autoCompactTokenLimit"].every((key) => values[key] === null || isPositiveSafeInteger(values[key])) || !(values.autoCompactScope === null || values.autoCompactScope === "total" || values.autoCompactScope === "body_after_prefix")) {
      throw new Error("Invalid response");
    }
    const runtime = "runtime" in data ? data.runtime : null;
    if (!runtime || typeof runtime !== "object" || !["distribution", "version", "executable", "linuxHome", "codexHome"].every((key) => runtime[key] === null || typeof runtime[key] === "string")) throw new Error("Invalid response");
    const models = data.models.map((model) => {
      if (!model || typeof model !== "object") throw new Error("Invalid model");
      const item2 = model;
      if (typeof item2.id !== "string" || typeof item2.name !== "string" || !Array.isArray(item2.reasoningEfforts) || !item2.reasoningEfforts.every((value) => typeof value === "string") || !Array.isArray(item2.serviceTiers) || !item2.serviceTiers.every((tier) => typeof tier?.id === "string" && typeof tier?.name === "string") || !(item2.defaultReasoningEffort === null || typeof item2.defaultReasoningEffort === "string")) throw new Error("Invalid model");
      return item2;
    });
    const resolved = runtime;
    const target = this.runtimeTarget().fields;
    const acknowledged = this.acknowledgedRuntime;
    if (!acknowledged || (acknowledged.originalSelection || target.wslDistribution || resolved.distribution !== null) && resolved.distribution?.toLowerCase() !== acknowledged.distribution || (acknowledged.originalSelection || target.wslCodexHome || resolved.codexHome !== null) && (resolved.codexHome === null || normalizeLinuxPath(resolved.codexHome) !== acknowledged.codexHome) || (acknowledged.originalSelection || target.wslCodexExecutable || resolved.executable !== null) && (resolved.executable === null || normalizeLinuxPath(resolved.executable) !== acknowledged.executable)) {
      this.invalidateRuntime();
      this.publish();
      if (this.cliRequested) this.checkRuntime();
      throw new Error("CLI state belongs to a different runtime");
    }
    const catalog = "catalog" in data && data.catalog && typeof data.catalog === "object" ? data.catalog : null;
    const source2 = catalog && "refresh" in catalog ? catalog.refresh : void 0;
    const apiProfile = "apiProfile" in data && data.apiProfile === true;
    let apiCatalog;
    if (source2 === "api-online") {
      const { total, native, checkedAt } = catalog;
      if (!apiProfile || !Number.isSafeInteger(total) || !Number.isSafeInteger(native) || total < models.length || native < models.length || total > 5e3 || native > 500 || !isPositiveSafeInteger(checkedAt) || checkedAt > 864e13) throw new Error("Invalid API catalog");
      apiCatalog = { total, native, checkedAt };
    } else if (apiProfile && method === "refreshModels") throw new Error("Missing API catalog");
    const catalogRefresh = apiCatalog ? "api-online" : method === "refreshModels" ? source2 === "native-updated" ? source2 : "native-cache" : void 0;
    return { available: true, runtime: resolved, config: values, models, catalogRefresh, apiProfile, apiCatalog };
  }
  stopNetworkRequest() {
    this.networkGeneration++;
    this.networkAbort?.abort();
    this.networkAbort = null;
    this.networkBusy = null;
  }
  clearNetworkEvidence() {
    this.stopNetworkRequest();
    this.networkEvidence = null;
    this.networkResults = [];
    this.networkError = null;
  }
  cancelNetwork() {
    this.clearNetworkEvidence();
    this.publish();
  }
  hasNetworkEvidence(url) {
    const runtime = this.acknowledgedRuntime;
    return Boolean(runtime && this.networkEvidence && this.networkEvidence.fingerprint === this.profileFingerprint && this.networkEvidence.distribution === runtime.distribution && this.networkEvidence.changedAt === runtime.changedAt && this.networkResults.some((result) => result.mode === "proxy" && result.proxyUrl === url && transportReachable(result)));
  }
  editNetworkMode(mode) {
    if (!isProxyMode(mode) || !this.snapshot().network.enabled) return;
    this.clearNetworkEvidence();
    this.networkDraft.mode = mode;
    this.publish();
  }
  editNetworkUrl(url) {
    if (!this.snapshot().network.enabled) return;
    this.clearNetworkEvidence();
    this.networkDraft.url = url;
    this.publish();
  }
  discardNetwork() {
    if (this.networkSaving) return;
    this.clearNetworkEvidence();
    this.networkDraft = {};
    this.publish();
  }
  restoreNetworkInheritance() {
    this.editNetworkMode("inherit");
  }
  useNetworkProxy(url) {
    const origin = normalizeProxyUrl(url);
    if (!this.snapshot().network.enabled || this.networkBusy || !origin || !this.hasNetworkEvidence(origin)) return;
    this.networkDraft = { mode: "proxy", url: origin };
    this.networkError = null;
    this.publish();
  }
  probeNetwork() {
    this.requestNetwork("probe");
  }
  detectNetwork() {
    this.requestNetwork("detect");
  }
  requestNetwork(method) {
    const state = this.snapshot();
    const origin = normalizeProxyUrl(state.network.url);
    const runtime = this.acknowledgedRuntime;
    if (this.disposed || !state.network.enabled || !runtime || runtime.changedAt === null || method === "probe" && state.network.mode === "proxy" && !origin) return;
    this.clearNetworkEvidence();
    const generation = this.networkGeneration;
    const fingerprint = this.profileFingerprint;
    const abort = new AbortController();
    this.networkAbort = abort;
    this.networkBusy = method;
    this.publish();
    const payload = method === "detect" ? {} : {
      mode: state.network.mode,
      ...state.network.mode === "proxy" ? { proxyUrl: origin } : {}
    };
    void Promise.resolve().then(() => {
      if (abort.signal.aborted || generation !== this.networkGeneration || this.disposed) return null;
      return this.accountRpc.call(NETWORK_RPC_CHANNEL, method, payload, abort.signal);
    }).then((reply) => {
      if (this.disposed || abort.signal.aborted || generation !== this.networkGeneration || fingerprint !== this.profileFingerprint || this.loginPending) return;
      if (!reply || typeof reply !== "object" || !("ok" in reply) || reply.ok !== true || !("value" in reply)) {
        this.networkError = "request";
        return;
      }
      const dto = decodeNetworkDTO(reply.value, method);
      const runtimeMismatch = dto && (dto.runtime.distribution.toLowerCase() !== runtime.distribution || dto.runtime.changedAt !== runtime.changedAt || !sameNetwork(dto.applied, this.networkApplied));
      if (runtimeMismatch) {
        this.acknowledgedFingerprint = null;
        this.acknowledgedRuntime = null;
        this.appliedProfileId = "";
        this.cliGeneration++;
        this.cliLoading = false;
        this.modelsRefreshing = false;
        this.modelsRefreshStatus = "idle";
      }
      if (!dto || runtimeMismatch || method === "probe" && (dto.results[0].mode !== state.network.mode || dto.results[0].proxyUrl !== (state.network.mode === "proxy" ? origin : null))) {
        this.networkError = "invalid-response";
        return;
      }
      this.networkPending = dto.pending;
      if (dto.pending) {
        this.acknowledgedFingerprint = null;
        this.appliedProfileId = "";
      }
      this.networkResults = dto.results;
      if (!dto.pending) this.networkEvidence = { fingerprint, distribution: runtime.distribution, changedAt: runtime.changedAt };
    }).catch(() => {
      if (!this.disposed && !abort.signal.aborted && generation === this.networkGeneration) this.networkError = "request";
    }).finally(() => {
      if (!this.disposed && generation === this.networkGeneration) {
        this.networkBusy = null;
        this.networkAbort = null;
        this.publish();
        if (this.cliRequested && !this.snapshot().runtimeApplied) this.checkRuntime();
      }
    });
  }
  saveNetwork() {
    const state = this.snapshot();
    if (this.disposed || !state.network.canSave) return;
    const url = normalizeProxyUrl(state.network.url);
    const mode = state.network.mode;
    const fingerprint = this.profileFingerprint;
    const generation = this.networkGeneration;
    this.networkSaving = true;
    this.networkError = null;
    this.publish();
    void (async () => {
      try {
        await this.assertNoPendingLogin();
        if (this.disposed || generation !== this.networkGeneration || fingerprint !== this.profileFingerprint || mode === "proxy" && !this.hasNetworkEvidence(url)) throw new Error("Network selection changed");
        this.transitionStartedAt = Date.now();
        await this.mutate([{ op: "set", path: ["wslProxyMode"], value: mode }, { op: "set", path: ["wslProxyUrl"], value: url }]);
        const accepted = this.scope.getSnapshot().value;
        if (accepted?.wslProxyMode !== mode || normalizeProxyUrl(accepted.wslProxyUrl) !== url) throw new Error("Network settings refused");
        this.networkDraft = {};
        this.invalidateRuntime(true);
      } catch (error) {
        if (!this.disposed) this.networkError = error instanceof AccountFailure ? error.key : "save";
      } finally {
        this.networkSaving = false;
        this.publish();
        if (!this.disposed && !this.networkError && this.cliRequested) this.checkRuntime();
      }
    })();
  }
  inject() {
    return {
      accountRpc: this.accountRpc,
      hooks: { codexCard: this.store },
      editWsl: (field, value) => this.editWsl(field, value),
      reset: () => this.reset(),
      save: () => this.save(),
      discard: () => this.discard(),
      saveProfile: (profile, activate) => this.saveProfile(profile, activate),
      activateProfile: (id2) => this.activateProfile(id2),
      removeProfile: (id2) => this.removeProfile(id2),
      refreshModels: () => this.refreshModels(),
      loadCli: () => this.loadCli(),
      checkRuntime: () => this.checkRuntime(),
      pauseRuntimeChecks: () => this.pauseRuntimeChecks(),
      clearSwitchCheck: () => {
        if (this.profileFailure && this.profileFailure !== "runtimeSaveFailed") {
          this.profileFailure = null;
          this.publish();
        }
      },
      setLoginPending: (pending) => this.setLoginPending(pending),
      editCli: (field, value) => this.editCli(field, value),
      editContext: (field, value) => this.editContext(field, value),
      saveCli: () => this.saveCli(),
      discardCli: () => this.discardCli(),
      editNetworkMode: (mode) => this.editNetworkMode(mode),
      editNetworkUrl: (url) => this.editNetworkUrl(url),
      probeNetwork: () => this.probeNetwork(),
      detectNetwork: () => this.detectNetwork(),
      useNetworkProxy: (url) => this.useNetworkProxy(url),
      saveNetwork: () => this.saveNetwork(),
      discardNetwork: () => this.discardNetwork(),
      restoreNetworkInheritance: () => this.restoreNetworkInheritance(),
      cancelNetwork: () => this.cancelNetwork()
    };
  }
};
function readRuntimeNetwork(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) || !("state" in value) || value.state !== "connected") return null;
  if ("selectionApplied" in value && value.selectionApplied !== true) return null;
  if (!("runtime" in value) || !value.runtime || typeof value.runtime !== "object" || Array.isArray(value.runtime)) return null;
  const runtime = value.runtime;
  if (runtime.source !== "wsl" || typeof runtime.distribution !== "string" || !runtime.distribution || !validDistribution2(runtime.distribution) || typeof runtime.codexHome !== "string" || !runtime.codexHome || !validLinuxPath(runtime.codexHome) || typeof runtime.path !== "string" || !runtime.path || !validLinuxPath(runtime.path)) return null;
  if ("selection" in value) {
    if (!value.selection || typeof value.selection !== "object" || Array.isArray(value.selection)) return null;
    const selection = value.selection;
    if (("wslProxyMode" in selection || "wslProxyUrl" in selection) && !("selectionApplied" in value && value.selectionApplied === true)) return null;
    if ("wslProxyUrl" in selection && !normalizeProxyUrl(selection.wslProxyUrl)) return null;
    return networkSelection(selection.wslProxyMode, selection.wslProxyUrl);
  }
  return { mode: "inherit" };
}
function matchesRuntime(value, fields, notBefore, network = { mode: "inherit" }, proxyUrl = DEFAULT_PROXY_URL) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const status = value;
  if (status.state !== "connected" || status.selectionPending === true || status.runtimePending === true || status.selectionApplied !== void 0 && status.selectionApplied !== true || status.runtimePending !== void 0 && typeof status.runtimePending !== "boolean" || status.selectionPending !== void 0 && typeof status.selectionPending !== "boolean" || !sameNetwork(readRuntimeNetwork(status), network) || !status.runtime || typeof status.runtime !== "object" || Array.isArray(status.runtime)) return false;
  const runtime = status.runtime;
  if (runtime.source !== "wsl" || typeof runtime.distribution !== "string" || !runtime.distribution || !validDistribution2(runtime.distribution) || typeof runtime.codexHome !== "string" || !runtime.codexHome || !validLinuxPath(runtime.codexHome) || typeof runtime.path !== "string" || !runtime.path || !validLinuxPath(runtime.path)) return false;
  if (Object.prototype.hasOwnProperty.call(status, "selection")) {
    const selection = status.selection;
    if (!selection || typeof selection !== "object" || Array.isArray(selection)) return false;
    const original = selection;
    const hasNetworkSelection = "wslProxyMode" in original || "wslProxyUrl" in original;
    if (proxyUrl === null || (hasNetworkSelection ? normalizeProxyUrl(original.wslProxyUrl ?? DEFAULT_PROXY_URL) !== proxyUrl : proxyUrl !== DEFAULT_PROXY_URL)) return false;
    if (typeof original.codexCommand !== "string" || original.codexCommand.trim().toLowerCase() !== "wsl" || !WSL_FIELDS.every((field) => typeof original[field] === "string") || !validDistribution2(original.wslDistribution) || !WSL_FIELDS.filter((field) => field !== "wslDistribution").every((field) => validLinuxPath(original[field]))) return false;
    return original.wslDistribution.trim().toLowerCase() === fields.wslDistribution.trim().toLowerCase() && WSL_FIELDS.filter((field) => field !== "wslDistribution").every((field) => normalizeLinuxPath(original[field]) === normalizeLinuxPath(fields[field])) && (!fields.wslDistribution || runtime.distribution.toLowerCase() === fields.wslDistribution.toLowerCase());
  }
  if (proxyUrl !== DEFAULT_PROXY_URL) return false;
  if (notBefore && (typeof status.changedAt !== "number" || status.changedAt < notBefore)) return false;
  return (!fields.wslDistribution || runtime.distribution.toLowerCase() === fields.wslDistribution.toLowerCase()) && (!fields.wslCodexHome || normalizeLinuxPath(runtime.codexHome) === normalizeLinuxPath(fields.wslCodexHome)) && (!fields.wslCodexExecutable || normalizeLinuxPath(runtime.path) === normalizeLinuxPath(fields.wslCodexExecutable)) && (!fields.wslDefaultCwd || typeof runtime.defaultCwd === "string" && normalizeLinuxPath(runtime.defaultCwd) === normalizeLinuxPath(fields.wslDefaultCwd));
}
function normalizeLinuxPath(value) {
  const path = value.trim();
  if (!path) return "";
  const parts = [];
  for (const part of path.split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return `${path.startsWith("/") ? "/" : ""}${parts.join("/")}`;
}
function serializeProfiles(profiles) {
  return profiles.map((profile) => ({
    id: profile.id,
    name: profile.name,
    wslDistribution: profile.wslDistribution,
    wslCodexExecutable: profile.wslCodexExecutable,
    wslCodexHome: profile.wslCodexHome,
    wslDefaultCwd: profile.wslDefaultCwd
  }));
}
function createProfileId(name, profiles) {
  const stem = name.trim().toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  const base = (/^[a-z]/.test(stem) ? stem : `profile-${stem}`).slice(0, 32).replace(/-+$/g, "") || "profile";
  const ids = new Set(profiles.map((profile) => profile.id.toLowerCase()));
  if (!ids.has(base)) return base;
  for (let suffix = 2; suffix <= MAX_ACCOUNT_PROFILES + 1; suffix++) {
    const tail = `-${suffix}`;
    const candidate = `${base.slice(0, 32 - tail.length).replace(/-+$/g, "")}${tail}`;
    if (!ids.has(candidate)) return candidate;
  }
  return "";
}
function normalizeProfiles(value) {
  if (!Array.isArray(value)) return [];
  const profiles = [];
  const ids = /* @__PURE__ */ new Set();
  const names = /* @__PURE__ */ new Set();
  const locations = /* @__PURE__ */ new Set();
  for (const item2 of value) {
    if (profiles.length >= MAX_ACCOUNT_PROFILES) break;
    const profile = normalizeProfile(item2);
    if (!profile || !isValidProfile(profile)) continue;
    const id2 = profile.id.toLowerCase();
    const name = profile.name.toLowerCase();
    const location = `${profile.wslDistribution.toLowerCase()}\0${profile.wslCodexHome.toLowerCase()}`;
    if (ids.has(id2) || names.has(name) || locations.has(location)) continue;
    ids.add(id2);
    names.add(name);
    locations.add(location);
    profiles.push(profile);
  }
  return profiles;
}
function normalizeProfile(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const item2 = value;
  if (!WSL_FIELDS.every((field) => typeof item2[field] === "string") || typeof item2.id !== "string" || typeof item2.name !== "string") return null;
  const strings = item2;
  return {
    id: strings.id.trim(),
    name: strings.name.trim(),
    wslDistribution: strings.wslDistribution.trim(),
    wslCodexExecutable: strings.wslCodexExecutable.trim(),
    wslCodexHome: strings.wslCodexHome.trim(),
    wslDefaultCwd: strings.wslDefaultCwd.trim()
  };
}
function normalizeProfileId(value) {
  return typeof value === "string" ? value.trim() : "";
}
function isValidProfile(profile) {
  return /^[a-z][a-z0-9-]{0,31}$/.test(profile.id) && profile.name.length >= 1 && profile.name.length <= 64 && !/[\x00-\x1f\x7f]/.test(profile.name) && validDistribution2(profile.wslDistribution) && validLinuxPath(profile.wslCodexExecutable) && Boolean(profile.wslCodexHome) && validLinuxPath(profile.wslCodexHome) && validLinuxPath(profile.wslDefaultCwd);
}
function isPositiveSafeInteger(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0;
}
function parseTokenCount(value) {
  const text3 = value.trim();
  if (!text3) return null;
  if (!/^[0-9]+$/.test(text3)) return void 0;
  const number = Number(text3);
  return isPositiveSafeInteger(number) ? number : void 0;
}
function parseScope(value) {
  if (!value) return null;
  return value === "total" || value === "body_after_prefix" ? value : void 0;
}
function validLinuxPath(value) {
  const path = value.trim();
  return !/[\\\x00-\x1f\x7f]/.test(value) && (path === "" || path.startsWith("/") && !path.startsWith("//"));
}
function validDistribution2(value) {
  const name = value.trim();
  return !/[\/\\\x00-\x1f\x7f]/.test(value) && (name === "" || !name.startsWith("-"));
}

// src/client/index.ts
var inject = ["slots", "theme", "locale", "sessions", "workspaces", "connection", "configForms", "uiSession", "uiWorkspace"];
function apply(ctx) {
  try {
    createGithubUpdaterToolkit(React2).installGithubUpdater(ctx, React2, {
      packageName: "dsh-codex-relay",
      repo: "dsh-codex-relay",
      repos: ["dsh-codex-relay-roy"]
    });
  } catch (err) {
    console.error("DSH-Codex Relay: GitHub updater unavailable:", err);
  }
  const advancedDebug = applyAdvancedDebug(ctx);
  applySessionOpenSync(ctx);
  applyConnectionStatus(ctx);
  applyRuntimeSettings(ctx);
  applyComposerControls(ctx);
  return withConversationRuntime(ctx, (inner) => {
    applyActivityPresentation(inner);
    installRelayMedia(inner);
    installProcessPresentation(inner, advancedDebug);
    return installModelSelection(inner, "relay-codex", "relay-codex", "relay-claude");
  });
}
function applyComposerControls(ctx) {
  installCodexStats(ctx);
  ctx.inject(["slots", "modelDirectories"], (scope) => {
    scope.slots.inject("conversation.input.right", () => scope.slots.register({
      name: "conversation.input.right",
      id: "dsh-codex-relay-controls",
      order: 10,
      locale: "relay.codex",
      inject: (sessionId) => ({ directory: scope.modelDirectories.directoryFor(sessionId).store })
    }, CodexRelayControls));
    scope.slots.inject("conversation.composer.dock", () => scope.slots.register({
      name: "conversation.composer.dock",
      id: "roy-codex-context",
      order: 10,
      locale: "relay.codex",
      inject: (sessionId) => ({ directory: scope.modelDirectories.directoryFor(sessionId).store })
    }, NativeContextDock));
    installWorkbench(scope);
  });
}
function applyRuntimeSettings(ctx) {
  const connection = ctx.get("connection");
  const card = new CodexCardController(
    ctx.configForms.get(CODEX_SETTINGS_NAMESPACE),
    void 0,
    connection.rpc
  );
  const face = card.inject();
  const workspaceImport = new WorkspaceImportController({
    workspaces: ctx.workspaces.list,
    sessions: sessionSelection(ctx),
    runtime: face.hooks.codexCard,
    scan: (cwd) => scanCodexWorkspace(cwd),
    run: (cwd, threadIds, onProgress) => importCodexWorkspace(cwd, { threadIds, onProgress }),
    refresh: () => refreshImportedWorkspace(ctx.sessions, ctx.workspaces)
  });
  ctx.effect(() => () => {
    workspaceImport.dispose();
    card.dispose();
  }, "relay-codex: settings controllers");
  const inject2 = () => ({ ...face, workspaceImport });
  ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
    name: "plugins.bundle.config",
    key: "dsh-codex-relay",
    locale: "relay.codex",
    inject: inject2
  }, CodexCard));
  ctx.slots.inject("plugins.row.config", () => ctx.slots.register({
    name: "plugins.row.config",
    key: "dsh-codex-relay#relay-codex-host",
    locale: "relay.codex",
    inject: inject2
  }, CodexCard));
}
function applyActivityPresentation(ctx) {
  ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
    name: "tool.call.toolview",
    key: CODEX_ACTIVITY_TOOL
  }, GroupedCodexToolActivityView));
  conversationEvents(ctx).register(codexActivityDefinition);
  ctx.slots.inject("conversation.chat.node", () => ctx.slots.register({
    name: "conversation.chat.node",
    key: "relay-codex-activity"
  }, CodexActivityView));
}
function applyConnectionStatus(ctx) {
  ctx.slots.inject("conversation.session.header.actions", () => ctx.slots.register({
    name: "conversation.session.header.actions",
    id: "relay-codex-connection-status",
    order: -19,
    locale: "relay.codex"
  }, CodexStatusBadge));
}
function applySessionOpenSync(ctx) {
  const selected = sessionSelection(ctx);
  ctx.effect(() => observeSessionOpen(
    {
      getSnapshot: () => ({ sessionId: selected.getSnapshot().current }),
      subscribe: (listener) => selected.subscribe(listener)
    },
    (sessionId, isLatestSelection) => syncOpenedCodexSessionAndRefresh(
      sessionId,
      () => refreshImportedWorkspace(ctx.sessions, ctx.workspaces),
      fetch,
      (rebuiltSessionId) => openDshSession(ctx, rebuiltSessionId),
      void 0,
      isLatestSelection
    ),
    (error) => console.warn("Codex open-time history sync failed:", error)
  ), "relay-codex: open-time history sync");
}
function applyAdvancedDebug(ctx) {
  ctx.effect(() => ctx.locale.register("relay.codex", { zh: zh2, en: en2 }), "relay-codex: dictionaries");
  const advancedDebug = new AdvancedDebugPreference();
  const hooks = { hooks: { advancedDebug } };
  ctx.effect(() => () => {
    advancedDebug.dispose();
  }, "relay-codex: advanced debug preference");
  ctx.slots.inject("plugins.bundle.settings", () => ctx.slots.register({
    name: "plugins.bundle.settings",
    id: "dsh-codex-relay-advanced-debug",
    order: 90,
    locale: "relay.codex",
    inject: () => ({ ...hooks, setAdvancedDebug: (enabled) => {
      advancedDebug.set(enabled);
    } })
  }, AdvancedDebugSection));
  ctx.slots.inject("conversation.session.header.actions", () => ctx.slots.register({
    name: "conversation.session.header.actions",
    id: "relay-codex-advanced-debug-guard",
    order: -20,
    inject: () => hooks
  }, AdvancedDebugGuard));
  ctx.slots.inject("conversation.session.header.utilities", () => {
    let removeShadow;
    const reconcile = () => {
      if (advancedDebug.getSnapshot()) {
        removeShadow?.();
        removeShadow = void 0;
      } else if (removeShadow === void 0) {
        removeShadow = ctx.slots.register({
          name: "conversation.session.header.utilities",
          id: "session-log-download",
          priority: -100
        }, HiddenSessionLogAction);
      }
    };
    const unsubscribe = advancedDebug.subscribe(reconcile);
    reconcile();
    return () => {
      unsubscribe();
      removeShadow?.();
    };
  });
  return advancedDebug;
}
/*! Bundled license information:

lucide-react/dist/esm/shared/src/utils/mergeClasses.mjs:
lucide-react/dist/esm/shared/src/utils/toKebabCase.mjs:
lucide-react/dist/esm/shared/src/utils/toCamelCase.mjs:
lucide-react/dist/esm/shared/src/utils/toPascalCase.mjs:
lucide-react/dist/esm/defaultAttributes.mjs:
lucide-react/dist/esm/shared/src/utils/hasA11yProp.mjs:
lucide-react/dist/esm/context.mjs:
lucide-react/dist/esm/Icon.mjs:
lucide-react/dist/esm/createLucideIcon.mjs:
lucide-react/dist/esm/icons/activity.mjs:
lucide-react/dist/esm/icons/book-open.mjs:
lucide-react/dist/esm/icons/chevron-left.mjs:
lucide-react/dist/esm/icons/chevron-right.mjs:
lucide-react/dist/esm/icons/file-pen-line.mjs:
lucide-react/dist/esm/icons/file-text.mjs:
lucide-react/dist/esm/icons/files.mjs:
lucide-react/dist/esm/icons/folder-open.mjs:
lucide-react/dist/esm/icons/image.mjs:
lucide-react/dist/esm/icons/list-checks.mjs:
lucide-react/dist/esm/icons/minus.mjs:
lucide-react/dist/esm/icons/plus.mjs:
lucide-react/dist/esm/icons/refresh-cw.mjs:
lucide-react/dist/esm/icons/search.mjs:
lucide-react/dist/esm/icons/terminal.mjs:
lucide-react/dist/esm/icons/wrench.mjs:
lucide-react/dist/esm/icons/x.mjs:
lucide-react/dist/esm/icons/zoom-in.mjs:
lucide-react/dist/esm/lucide-react.mjs:
  (**
   * @license lucide-react v1.37.0 - ISC
   *
   * This source code is licensed under the ISC license.
   * See the LICENSE file in the root directory of this source tree.
   *)
*/

return module.exports;}});
