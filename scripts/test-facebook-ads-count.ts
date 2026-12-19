import {build} from "esbuild";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {scanPageAds} from "../src/features/facebook-pages/server/services/facebookScanService.js";
const names=["Country Radio Keepsakes","Arrowhead Sideline Daily"];
const ads=await Promise.all(names.map(async (n,i)=>process.argv[2]?scanPageAds(process.argv[2]+"/"+n):{
  sections:[],rawCopy:"",assets:Array.from({length:i?2:4},(_,k)=>({fileName:k+".png",sizeBytes:1}))
}));
const bundle=await build({stdin:{resolveDir:process.cwd(),loader:"tsx",contents:
  'import {createRoot} from "react-dom/client"; import Manager from "./src/features/facebook-pages/components/FacebookPageManager";createRoot(document.querySelector("main")).render(<Manager/>);'},
  plugins:[{name:"isolated-workspace",setup(b){
    b.onLoad({filter:/useFacebookViaWorkspace\.ts$/},()=>({resolveDir:process.cwd(),contents:
      'import {useCallback,useState} from "react";export function useFacebookViaWorkspace(){const [workspace,set]=useState({selectedViaId:"test",query:"",activeView:"posts",activePageTab:"ads",selectedPageFolder:"Country Radio Keepsakes",importText:"",importParentFolder:"",importOpen:false,form:{label:"",parentFolder:"",notes:"",proxy:"",via:"",assignedPageFolders:[]},editor:null});return {workspace,ready:true,update:useCallback((k,v)=>set(p=>({...p,[k]:v})),[])}}'}));
  }}],bundle:true,write:false,platform:"browser",jsx:"automatic",define:{"import.meta":"{}"},loader:{".css":"empty"}});
const browser=await chromium.launch({channel:"chrome",headless:true});
try{
  const page=await browser.newPage();
  page.setDefaultTimeout(6000);
  page.on("pageerror",e=>console.error(e.message,bundle.outputFiles[0].text.split("\n")[Number(e.stack?.match(/anonymous>:(\d+)/)?.[1])-1]));
  const via={id:"test",parentFolder:"test",assignedPageFolders:names,session:"closed",label:"Test"};
  const items=names.map(name=>({viaId:"test",name,folderName:name,adsCount:0,postCount:0,blogCount:0}));
  const pager={page:1,pageSize:10,totalPages:1,totalCount:2};
  let empty=false;
  await page.route("**/*",route=>{
    const url=decodeURIComponent(new URL(route.request().url()).pathname);
    if(url==="/")return route.fulfill({contentType:"text/html",body:"<main></main>"});
    const data=url.endsWith("/facebook-pages/")?{...pager,items:[via],allFilteredIds:["test"],summary:{},selectedVia:via}:
      url.endsWith("/pages")?{...pager,items,allPages:items,selectedPage:items[0]}:
      url.endsWith("/ads")?empty?{assets:[],sections:[],rawCopy:""}:ads[url.includes(names[0])?0:1]:[];
    return route.fulfill({json:{success:true,data}});
  });
  await page.goto("http://test.local/");
  await page.addScriptTag({content:bundle.outputFiles[0].text});
  const check=async(n:number)=>{
    const tab=page.locator("button").filter({hasText:/Quảng cáo/}).first();
    await tab.filter({hasText:"("+n+")"}).waitFor();
    assert.equal(await page.locator('img[src*="ads-assets"]').count(),n);
    console.log(await tab.innerText(),n,"cards");
  };
  await check(ads[0].assets.length);
  await page.locator("select").first().selectOption(names[1]);
  await check(ads[1].assets.length);
  await page.locator("select").first().selectOption(names[0]);
  await check(ads[0].assets.length);
  empty=true;
  await page.evaluate(()=>window.dispatchEvent(new Event("focus")));
  await check(0);
  console.log("PASS stale Page metadata, switching Pages and empty ads");
} finally {await browser.close();}
