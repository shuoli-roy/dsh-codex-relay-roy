import test from 'node:test';
import assert from 'node:assert/strict';
import {workspaceLinks} from '../workspace-links.mjs';
import {mediaMarkdown} from '../relay-media.mjs';
const cwd='D:\\Example workspace\\Demo mode', dir='/mnt/d/Example workspace/Demo mode/Relay-Media-Test';
test('quoted path, Chinese, spaces, parentheses, normal links and percent escapes resolve consistently',()=>{
 const extra='中文 图片 测试 (2026)/测试图片 (最终版).png';
 const raw=`[dir](<${dir}>) [图](<${dir}/${extra}>)\n![preview](${dir.replaceAll(' ','%20')}/dashboard.png)`;
 const expected=`[dir](<./Relay-Media-Test>) [图](<./Relay-Media-Test/${extra}>)\n![preview](<./Relay-Media-Test/dashboard.png>)`;
 assert.equal(mediaMarkdown(raw,cwd),expected);assert.equal(workspaceLinks(expected,cwd),expected);
});
test('unrelated paths, inline and fenced code, remote URLs, traversal and old projection stay unchanged',()=>{
 const keep=`[unrelated](<${dir}/../outside.png>) [code](https://example.com/a.png) [prefix](<${dir.replace('mode','mode2')}/x.png>)\n\`[a](<${dir}/x.png>)\`\n~~~\n[eg](<${dir}/x.png>)\n~~~`;
 assert.equal(workspaceLinks(keep,cwd),keep);assert.equal(mediaMarkdown(`![old](<${dir}/x.png>)`),`[old](<${dir}/x.png>)`);
});
