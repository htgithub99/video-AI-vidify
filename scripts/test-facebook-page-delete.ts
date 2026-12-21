import assert from "node:assert/strict";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { deletePostsFromPageFolder as remove } from "../src/features/facebook-pages/server/services/facebookViaService.js";
import { scanPosts } from "../src/features/facebook-pages/server/services/facebookScanService.js";

async function run() {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "vidify-delete-test-"));
  try {
    for (const hard of [false, true]) for (const first of ["post", "blog"] as const) {
      const page = path.join(root, first + hard);
      const folder = path.join(page, "posts", "002");
      const write = async (name: string, value = "data") => {
        const file = path.join(folder, name);
        await fs.mkdir(path.dirname(file), { recursive: true });
        await fs.writeFile(file, value);
      };
      for (const file of ["content.txt", "media.png", "blog/article.md", "blog/cover.jpg", "trang_thai_dang_blog.txt", "keep.txt"]) await write(file);
      await write("post.json", JSON.stringify({ blog: { title: "Web", url: "https://example.org" }, custom: 42 }));
      await assert.rejects(remove(page, ["002"], "invalid" as never, hard));
      await assert.rejects(remove(page, ["002","../002"], first, hard));
      const result = await remove(page, ["002","002","missing"], first, hard);
      assert.equal(result.deletedCount, 1);
      assert.equal((await remove(page, ["002"], first, hard)).deletedCount, 0);
      const [item] = await scanPosts(page);
      assert.equal(item.postDeleted, first === "post");
      assert.equal(item.hasBlogContent, false);
      assert.equal(JSON.parse(await fs.readFile(path.join(folder,"post.json"),"utf8")).custom, 42);
      for (const file of ["blog", "trang_thai_dang_blog.txt"]) {
        await assert.rejects(fs.stat(path.join(folder,file)), {code:"ENOENT"});
      }
      for (const file of ["content.txt","media.png"]) {
        if (first === "post") await assert.rejects(fs.stat(path.join(folder,file)), {code:"ENOENT"});
        else assert.equal(await fs.readFile(path.join(folder,file),"utf8"),"data");
      }
      if (!hard) {
        const [dir] = await fs.readdir(result.trashDir);
        assert.equal(await fs.readFile(path.join(result.trashDir,dir,"blog/cover.jpg"),"utf8"),"data");
        assert.equal(await fs.readFile(path.join(result.trashDir,dir, first === "post" ? "media.png" : "blog/article.md"),"utf8"),"data");
      } else await assert.rejects(fs.stat(path.join(page,"_trash")));
      await remove(page, ["002"], first === "post" ? "blog" : "post", hard);
      assert.equal(await fs.readFile(path.join(folder,"keep.txt"),"utf8"),"data");
      const [after] = await scanPosts(page);
      assert.ok(after.postDeleted && !after.hasBlogContent);
      const other = path.join(page,"posts","003");
      await fs.mkdir(other);
      await fs.writeFile(path.join(other,"content.txt"),"[CAPTION]\nHi");
      await fs.writeFile(path.join(other,"post.json"),JSON.stringify({blog:{url:"https://example.org"}}));
      await remove(page,["003"],"post",hard);
      assert.equal((await remove(page,["003"],"blog",hard)).deletedCount,0);
      await assert.rejects(fs.stat(other), {code:"ENOENT"});
      await fs.mkdir(other);
      await fs.writeFile(path.join(other,"noi_dung.txt"),"test");
      await fs.writeFile(path.join(other,"bai_blog.md"),"# Web");
      const fourth = path.join(page,"posts","004");
      await fs.mkdir(path.join(fourth,"blog"), {recursive:true});
      await fs.writeFile(path.join(fourth,"blog","article.md"),"# Another article");
      await fs.writeFile(path.join(fourth,"content.txt"),"Another post");
      assert.equal((await remove(page,["003","004"],"post",hard)).deletedCount,2);
      await assert.rejects(fs.stat(fourth), {code:"ENOENT"});
      await fs.mkdir(other);
      await fs.writeFile(path.join(other,"content.txt"),"Concurrent");
      await fs.writeFile(path.join(other,"bai_blog.md"),"# Web");
      await Promise.all([remove(page,["003"],"blog",hard),remove(page,["003"],"post",hard)]);
      await assert.rejects(fs.stat(other), {code:"ENOENT"});
    }
    console.log("Facebook/Web delete tests passed");
  } finally {
    assert.equal(path.dirname(root),path.resolve(os.tmpdir()));
    assert.ok(path.basename(root).startsWith("vidify-delete-test-"));
    await fs.rm(root,{recursive:true,force:true});
  }
}
run().catch(error=>{ console.error(error); process.exitCode=1; });
