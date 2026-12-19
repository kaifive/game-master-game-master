import { describe, expect, test, vi } from "vitest";
import { folderId, parseFolder, photoSrc } from "./rules";
import { MAX_FOLDERS, createFolderReader } from "./drive";

/** A trimmed copy of Drive's public folder listing page (embeddedfolderview). */
const entry = (id: string, title: string, type: string, folder = false) =>
  `<div class="flip-entry" id="entry-${id}" tabindex="0" role="link"><div class="flip-entry-info"><a href="https://drive.google.com/${folder ? `drive/folders/${id}` : `file/d/${id}/view?usp=drive_web`}" target="_blank"><div class="flip-entry-thumb"><img src="https://lh3.google.com/u/0/d/${id}=s190-p-k-nu" alt="${title}"></div><div class="flip-entry-list-icon"><div class="flip-entry-list-icon-inner"><img src="https://drive-thirdparty.googleusercontent.com/16/type/${type}" alt="${type}"></div></div><div class="flip-entry-title">${title}</div></a></div><div class="flip-entry-last-modified"><div>Dec 16</div></div></div>`;
const page = (entries: string) =>
  `<!DOCTYPE html><html><head><title>Tv photos</title></head><body><div id="flip-contents" class="flip-contents flip-list-view"><div class="flip-entries">${entries}</div></div></body></html>`;

describe("slideshow photos from Drive (spec 35)", () => {
  test("S35-AC4: a folder link or id gives the folder id", () => {
    const id = "1Ux3XNSEtZWCzxilh48e4On-m6mppwrXT";
    expect(folderId(id)).toBe(id);
    expect(folderId(`https://drive.google.com/drive/folders/${id}`)).toBe(id);
    expect(folderId(`https://drive.google.com/drive/u/0/folders/${id}?usp=sharing`)).toBe(id);
    expect(folderId(`https://drive.google.com/embeddedfolderview?id=${id}`)).toBe(id);
    expect(folderId("not a folder")).toBeNull();
    expect(folderId("")).toBeNull();
  });

  test("S35-AC4: the listing keeps only images, in the folder's order, with Drive image addresses", () => {
    const html = page(
      entry("aaaaaaaaaaaaaaaaaaaa1", "01 dinner.jpg", "image/jpeg") +
        entry("ffffffffffffffffffff1", "Old", "application/vnd.google-apps.folder", true) +
        entry("vvvvvvvvvvvvvvvvvvvv1", "clip.mov", "video/quicktime") +
        entry("bbbbbbbbbbbbbbbbbbbb2", "02 &amp; friends.HEIC", "image/heic") +
        entry("dddddddddddddddddddd3", "notes.pdf", "application/pdf") +
        entry("cccccccccccccccccccc3", "03.png", "image/png"),
    );
    expect(parseFolder(html)).toEqual([
      { id: "aaaaaaaaaaaaaaaaaaaa1", src: photoSrc("aaaaaaaaaaaaaaaaaaaa1") },
      { id: "bbbbbbbbbbbbbbbbbbbb2", src: photoSrc("bbbbbbbbbbbbbbbbbbbb2") },
      { id: "cccccccccccccccccccc3", src: photoSrc("cccccccccccccccccccc3") },
    ]);
    expect(photoSrc("abc")).toBe("https://drive.google.com/thumbnail?id=abc&sz=w1920");
    expect(parseFolder(page(""))).toEqual([]);
  });

  test("S35-AC4: an image whose type icon is missing is still kept by its file name", () => {
    const html = page(
      entry("aaaaaaaaaaaaaaaaaaaa1", "IMG_1.JPG", "x").replace(
        /<img src="https:\/\/drive-third[^>]*>/,
        "",
      ) +
        entry("bbbbbbbbbbbbbbbbbbbb2", "readme.txt", "x").replace(
          /<img src="https:\/\/drive-third[^>]*>/,
          "",
        ),
    );
    expect(parseFolder(html).map((p) => p.id)).toEqual(["aaaaaaaaaaaaaaaaaaaa1"]);
  });

  test("S35-AC4: a failed read falls back to the last good list, and with none gives no photos", async () => {
    const id = "aaaaaaaaaaaaaaaaaaaa1";
    const fetchPage = vi
      .fn<(url: string) => Promise<string>>()
      .mockResolvedValueOnce(page(entry(id, "a.jpg", "image/jpeg")))
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce("<html>a sign-in page, not a folder</html>");
    const warn = vi.fn();
    const read = createFolderReader(fetchPage, warn);
    expect((await read("F1")).map((p) => p.id)).toEqual([id]);
    expect(fetchPage).toHaveBeenCalledWith("https://drive.google.com/embeddedfolderview?id=F1");
    expect((await read("F1")).map((p) => p.id)).toEqual([id]);
    // A page that isn't a folder listing at all counts as a failed read, not an empty folder.
    expect((await read("F1")).map((p) => p.id)).toEqual([id]);
    expect(warn).toHaveBeenCalledTimes(2);
    const fresh = createFolderReader(() => Promise.reject(new Error("down")), warn);
    expect(await fresh("F2")).toEqual([]);
  });

  test("S35-AC4: photos in sub-folders, two levels down, come after the folder's own", async () => {
    const pages: Record<string, string> = {
      ROOT: page(
        entry("aaaaaaaaaaaaaaaaaaaa1", "a.jpg", "image/jpeg") +
          entry("formresponsesfolder1", "Party photos (File responses)", "folder", true),
      ),
      formresponsesfolder1: page(
        entry("questionfolder000001", "Your photos (File responses)", "folder", true),
      ),
      questionfolder000001: page(
        entry("bbbbbbbbbbbbbbbbbbbb2", "b.HEIC", "image/heic") +
          entry("vvvvvvvvvvvvvvvvvvvv1", "clip.mov", "video/quicktime") +
          entry("toodeepfolder0000001", "deeper", "folder", true),
      ),
      toodeepfolder0000001: page(entry("cccccccccccccccccccc3", "c.jpg", "image/jpeg")),
    };
    const fetchPage = vi.fn((url: string) => {
      const id = new URL(url).searchParams.get("id") ?? "";
      const html = pages[id];
      return html ? Promise.resolve(html) : Promise.reject(new Error("missing"));
    });
    const read = createFolderReader(fetchPage, vi.fn());
    expect((await read("ROOT")).map((p) => p.id)).toEqual([
      "aaaaaaaaaaaaaaaaaaaa1",
      "bbbbbbbbbbbbbbbbbbbb2",
    ]);
    expect(fetchPage).toHaveBeenCalledTimes(3);
  });

  test("S35-AC4: a folder with many sub-folders reads at most a dozen folders", async () => {
    const many = Array.from({ length: 30 }, (_, i) => `subfolder${String(i).padStart(10, "0")}`);
    const fetchPage = vi.fn((url: string) => {
      const id = new URL(url).searchParams.get("id") ?? "";
      return Promise.resolve(
        id === "ROOT"
          ? page(many.map((f) => entry(f, f, "folder", true)).join(""))
          : page(entry(`photo-${id}`, "p.jpg", "image/jpeg")),
      );
    });
    const photos = await createFolderReader(fetchPage, vi.fn())("ROOT");
    expect(fetchPage).toHaveBeenCalledTimes(MAX_FOLDERS);
    expect(photos).toHaveLength(MAX_FOLDERS - 1);
  });
});
