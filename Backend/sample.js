import { randomUUID, createHash } from "node:crypto";
// Each local walkthrough has an isolated user and real downloadable sample files.
export async function seed(q, blobs, owner, request, reserve) {
  const folders = ["Design studio", "Personal", "Projects", "Finance"];
  const parents = folders.map(() => randomUUID());
  for (const [index, name] of folders.entries()) {
    await q(
      "INSERT INTO drive.items(id,owner,name,folder) VALUES ($1,$2,$3,true)",
      [parents[index], owner, name],
    );
  }
  const fixtures = [
    [
      "Project brief.md",
      "# Mini Drive\n\nBuild a private place to collect, organize and share files.\n\n## Release checklist\n- Check uploads and search\n- Test file recovery\n- Review active shares",
    ],
    [
      "Monthly expenses.csv",
      "Category,Amount (INR)\nRent,7000\nGroceries,3200\nTravel,1500\n",
    ],
    [
      "Interview notes.txt",
      "Walk through one file from upload to download. Show the request ID in Activity. Then trash the file and restore it.",
    ],
    [
      "Release checklist.md",
      "# Release checklist\n\n- Review access\n- Check quotas\n- Restore a file from the bin",
    ],
    [
      "Customer feedback.csv",
      "Topic,Rating\nSearch,5\nFile preview,4\nUpload,5",
    ],
    [
      "Weekend reading.txt",
      "A little time for reading, drawing and long walks.",
    ],
    ["Brand palette.txt", "Primary #006c88. Ink #19364b. Background #f6fafc."],
    [
      "Reading list.md",
      "# Personal reading\n- API design\n- PostgreSQL fundamentals",
    ],
    [
      "Test checklist.md",
      "# Smoke test\n- Upload and download\n- Check permissions",
    ],
    ["Savings.csv", "Month,Savings\nOctober,4000\nNovember,4500\n"],
  ];
  await reserve(
    fixtures.reduce((sum, [, text]) => sum + Buffer.byteLength(text), 0),
  );
  for (const [index, [name, text]] of fixtures.entries()) {
    const file = randomUUID(),
      data = Buffer.from(text);
    await blobs.put(file, data);
    await q(
      "INSERT INTO drive.items(id,owner,name,bytes,mime,favorite,modified,created,checksum,parent) VALUES ($1,$2,$3,$4,'text/plain',$5,$6,$6,$7,$8)",
      [
        file,
        owner,
        name,
        data.length,
        index === 0 || index === 2,
        new Date(Date.now() - (index + 1) * 3600000),
        createHash("sha256").update(data).digest("hex"),
        parents[index - 6] || null,
      ],
    );
    await q(
      "INSERT INTO drive.events(owner,action,label,request_id,at) VALUES ($1,'Uploaded',$2,$3,$4)",
      [owner, name, request, new Date(Date.now() - (index + 1) * 3600000)],
    );
  }
}
