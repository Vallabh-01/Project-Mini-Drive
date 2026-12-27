import { FileText, FileImage, FileSpreadsheet, File } from "lucide-react";
export function Badge({ item }) {
  const ext = item.name.split(".").pop()?.toLowerCase() || "";
  const [Icon, color] = ["csv", "xls", "xlsx"].includes(ext)
    ? [FileSpreadsheet, "green"]
    : ["png", "jpg", "jpeg", "webp", "gif"].includes(ext)
      ? [FileImage, "violet"]
      : ext === "pdf"
        ? [FileText, "red"]
        : ["md", "doc", "docx", "txt"].includes(ext)
          ? [FileText, "blue"]
          : [File, "gray"];
  return (
    <span className={"badge " + color}>
      <Icon />
    </span>
  );
}
