import { useState, useEffect } from "react";
import { Plus, Copy, Check, Save, Eye, Code2, BookOpen, GraduationCap, TrendingUp, Archive, Loader2, RotateCcw, Trash2 } from "lucide-react";
import Field from "../shared/field";
import TagBlock, { renderTagBlockHTML } from "../shared/tagBlock";
import MoveButtons from "../shared/moveButtons";
import RecordsPanel from "../shared/recordsPanel";
import RecordViewer from "../shared/recordViewer";
import RichTextEditor from "../shared/RichTextEditorRsn";
import { uid, esc, inputCls } from "../shared/utils";
import DocumentUploadModal from "../shared/documentUploadModal";
import useConfirmDelete from "../shared/useConfirmDelete";


const FONT = "'Yu Gothic UI','Yu Gothic','Meiryo','Segoe UI',Arial,sans-serif";

// ---------- factories ----------

function makeItem(overrides = {}) {
    return Object.assign(
        {
            id: uid(),
            title: "",
            status: "",
            statusColor: "",
            statusCustom: "",
            body: "",
            tag: null,
            docs: [],
            ...overrides,
        }
    );
}

// ---------- seed data ----------
const STATUS_PRESETS = {
    Ongoing: { label: "Ongoing", color: "#f59e0b" },
    Completed: { label: "Completed", color: "#10b981" },
    ITP: { label: "Invitation to Participate", color: "#b172c2" },
    New: { label: "New", color: "#d6ce5a" },
    forNoting: { label: "For Noting", color: "#6b7280" },
}
const defaultAnnouncements = () => [
    makeItem({
        title: "",
        status: "New",
        statusColor: "#16865c",
    }),
];


// ---------- email-safe bullet conversion ----------
// RichTextEditor's toolbar produces plain <ul>/<ol><li>, which Outlook desktop
// renders inconsistently. The template uses a two-column bulletproof table
// instead, so convert at export time — never touch what's stored in state.
function convertContentForEmail(html) {
    if (!html) return html;

    let output = html;

    // Normalise paragraphs for Outlook.
    output = output.replace(
        /<p(?:\s[^>]*)?>/gi,
        `<p style="margin:0 0 10px 0;font-family:${FONT};font-size:14px;line-height:24px;mso-line-height-rule:exactly;">`
    );

    // Convert lists to bulletproof tables.
    output = output.replace(
        /<(ul|ol)>([\s\S]*?)<\/\1>/gi,
        (match, tag, inner) => {
            const items = [...inner.matchAll(/<li>([\s\S]*?)<\/li>/gi)].map(
                (m) => m[1].trim()
            );

            const isOrdered = tag.toLowerCase() === "ol";

            const rows = items
                .map((text, i) => {
                    const marker = isOrdered ? `${i + 1}.` : "&bull;";

                    return `
<tr>
  <td valign="top" width="20"
      style="font-family:${FONT};font-size:14px;line-height:24px;mso-line-height-rule:exactly;color:#2d3748;">
    ${marker}
  </td>
  <td valign="top"
      style="font-family:${FONT};font-size:14px;line-height:24px;mso-line-height-rule:exactly;color:#2d3748;padding:0 0 5px 0;">
    ${text}
  </td>
</tr>`;
                })
                .join("");

            return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="border-collapse:collapse;">${rows}</table>`;
        }
    );

    return output;
}
function normalizeLinksForEmail(html) {
    if (!html) return html;
    return html.replace(
        /(<a\s+[^>]*href=")([^"]*)(")/gi,
        (match, pre, url, post) => {
            const trimmed = url.trim();
            if (
                !trimmed ||
                /^https?:\/\//i.test(trimmed) ||
                /^mailto:/i.test(trimmed) ||
                /^tel:/i.test(trimmed)
            ) {
                return match;
            }
            const cleaned = trimmed.replace(/^\/+/, "");
            return `${pre}https://${cleaned}${post}`;
        }
    );
}
// ---------- reverse of the above, for pulling hand-edited HTML back into the editor ----------
// Detects the specific two-column bulletproof tables produced by convertBulletsForEmail
// and turns them back into <ul>/<ol><li> so RichTextEditor's toolbar keeps working on them.
function convertEmailTablesToBullets(containerEl) {
    const tables = Array.from(containerEl.querySelectorAll("table"));
    tables.forEach((table) => {
        const rows = Array.from(table.querySelectorAll("tr"));
        if (!rows.length) return;
        let isOrdered = null;
        const items = [];
        for (const row of rows) {
            const tds = row.querySelectorAll("td");
            if (tds.length !== 2) {
                items.length = 0;
                break;
            }
            const marker = tds[0].textContent.trim();
            if (marker === "•" || marker === "\u2022") {
                if (isOrdered === true) {
                    items.length = 0;
                    break;
                }
                isOrdered = false;
            } else if (/^\d+\.$/.test(marker)) {
                if (isOrdered === false) {
                    items.length = 0;
                    break;
                }
                isOrdered = true;
            } else {
                items.length = 0;
                break;
            }
            items.push(tds[1].innerHTML.trim());
        }
        if (items.length && isOrdered !== null) {
            const tag = isOrdered ? "ol" : "ul";
            const wrapper = table.ownerDocument.createElement("div");
            wrapper.innerHTML = `<${tag}>${items.map((it) => `<li>${it}</li>`).join("")}</${tag}>`;
            table.replaceWith(...Array.from(wrapper.childNodes));
        }
    });
}

function getDateTime() {
    return new Date().toLocaleTimeString([], {
        hour: "2-digit",
        minute: "2-digit",
    });
}

function dividerRow() {
    return `<tr><td style="padding:0 24px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td height="32" style="height:32px;border-bottom:1px solid #e5e7eb;font-size:1px;line-height:1px;">&nbsp;</td></tr></table></td></tr>`;
}
function getStatusLabel(item) {
    if (!item.status) return "";
    if (item.status === "custom") return item.statusCustom || "";
    return STATUS_PRESETS[item.status]?.label || item.status;
}

function renderStatusBadgeHTML(item, font, bottomPad = 14) {
    const label = getStatusLabel(item);
    if (!label.trim()) return "";
    const color = item.statusColor || STATUS_PRESETS[item.status]?.color || "#262261";
    return `<td align="right" valign="top" style="white-space:nowrap;padding:2px 0 ${bottomPad}px 12px;">
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td style="background-color:${esc(color)};border-radius:12px;padding:4px 12px;font-family:${font};font-size:11px;line-height:14px;font-weight:bold;color:#ffffff;white-space:nowrap;" data-f="status-badge">${esc(label)}</td></tr></table>
</td>`;
}

function StatusBadgePicker({ item, onChange }) {
    const isCustom = item.status === "custom";
    const defaultColor = STATUS_PRESETS[item.status]?.color;

    const handleStatusChange = (e) => {
        const value = e.target.value;

        onChange({
            status: value,
            statusColor: STATUS_PRESETS[value]?.color || "",
            statusCustom: value === "custom" ? item.statusCustom : "",
        });
    };

    return (
        <div className="flex items-center gap-2 mb-3">
            <select className="text-sm border border-gray-300 rounded px-2 py-1" value={item.status || ""} onChange={handleStatusChange}>
                <option value="">No status</option>
                <option value="Ongoing">Ongoing</option>
                <option value="Completed">Completed</option>
                <option value="ITP">Invitation to Participate</option>
                <option value="New">New</option>
                <option value="forNoting">For Noting</option>
                <option value="custom">Custom</option>
            </select>

            {isCustom && (
                <input
                    type="text"
                    className="text-sm border border-gray-300 rounded px-2 py-1 flex-1"
                    placeholder="Custom status label"
                    value={item.statusCustom || ""}
                    onChange={(e) => onChange({ statusCustom: e.target.value })}
                />
            )}

            {item.status && (
                <input
                    type="color"
                    className="h-7 w-9 border border-gray-300 rounded cursor-pointer p-0"
                    value={item.statusColor || defaultColor || "#262261"}
                    onChange={(e) => onChange({ statusColor: e.target.value })}
                    title="Badge color"
                />
            )}
        </div>
    );
}
// ---------- HTML builders ----------


function buildAnnouncementHTML(item) {
    const statusLabel = getStatusLabel(item);

    const statusHTML = statusLabel
        ? `<span class="status"
            style="background-color:${esc(
            item.statusColor ||
            STATUS_PRESETS[item.status]?.color ||
            "#262261"
        )}">
            ${esc(statusLabel)}
           </span>`
        : "";

    const noticeHTML =
        item.showNotice && item.notice.trim()
            ? `
                <div class="notice">
                    ${convertContentForEmail(item.notice)}
                </div>
            `
            : "";

    const docsHTML = renderDocumentsHTML(item.docs || []);

    return `
        <article class="content-card"
            data-id="${esc(item.id)}">

            <button
                class="article-toggle"
                type="button"
                aria-expanded="false">

                <div class="article-heading">
                    <h3>${esc(item.title)}</h3>

                    ${statusHTML}

                    <span class="dropdown-icon">
                        &#9662;
                    </span>
                </div>
            </button>

            <div class="article-content">

                <div class="article-body">
                    ${convertContentForEmail(item.body)}
                </div>

                ${noticeHTML}

                ${docsHTML}

            </div>
        </article>
    `;
}
function renderDocumentsHTML(docs = []) {
    if (!docs.length) return "";

    return `
<div data-f="docs" style="margin:8px 0 12px 0;">
  ${docs
            .map(
                (doc) => `
<p style="margin:0 0 4px 0;font-family:${FONT};font-size:13px;line-height:20px;">
  <a
    href="${esc(doc.url)}"
    target="_blank"
    style="color:#1b75bc;text-decoration:underline;"
  >
    ${esc(doc.label)}
  </a>
</p>`
            )
            .join("")}
</div>`;
}
function buildFullHTML({
    issueTag,
    items,
}) {
    const bannerUrl = "https://raw.githubusercontent.com/Webster2316/AI_Bulletin_Draft/refs/heads/main/Banner7.png";
    const announcementsHTML = items
        .map(buildAnnouncementHTML)
        .join("\n");

    return `
<!DOCTYPE html>
<html lang="en">

<head>
    <meta charset="UTF-8" />
    <meta name="viewport"
        content="width=device-width, initial-scale=1.0" />

    <title>Maritime Career Compass</title>
    <style>
    * {
      box-sizing: border-box;
    }

    body {
      margin: 0;
      background: #eef2f5;
      color: #2d3748;
      font-family: "Yu Gothic UI", "Yu Gothic", Meiryo, "Segoe UI", Arial, sans-serif;
      line-height: 1.7;
    }

    .newsletter {
      max-width: 900px;
      margin: 32px auto;
      background: #fff;
      border: 1px solid #d4dde8;
    }

    .banner {
      display: block;
      width: 100%;
      height: auto;
    }

    .issue {
      margin: 0;
      padding: 20px 28px;
      background: #f2f5fe;
      color: #244c52;
      font-size: 1.45rem;
    }

    main {
        padding: 0 28px 28px;
    }

    .content-section {
      margin-bottom: 34px;
    }

    .content-section > h2 {
      margin: 0 -28px 22px;
      padding: 10px 20px;
      background: #262261;
      color: #fff;
      text-align: center;
      font-size: 1.15rem;
    }

    .content-card {
      padding-bottom: 24px;
      margin-bottom: 24px;
      border-bottom: 1px solid #e5e7eb;
    }
    
    .content-card:last-child {
        padding-bottom: 0;
        margin-bottom: 0;
        border-bottom: none;
    }
    /* Dropdown header */

    .article-toggle {
      display: block;
      width: 100%;
      padding: 0;
      border: none;
      background: transparent;
      text-align: left;
      font-family: inherit;
      cursor: pointer;
    }

    .article-heading {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 16px;
    }

    h3 {
      margin: 0;
      color: #1b75bc;
      font-size: 1.35rem;
      line-height: 1.35;
    }

    .dropdown-icon {
      flex: 0 0 auto;
      color: #262261;
      font-size: 1.2rem;
      transition: transform 0.2s ease;
    }

    .article-toggle.active .dropdown-icon {
      transform: rotate(180deg);
    }

    .article-toggle:hover h3 {
      color: #262261;
    }

    .article-toggle:focus-visible {
      outline: 2px solid #1b75bc;
      outline-offset: 5px;
    }

    /* Dropdown content */

    .article-content {
      display: none;
      padding-top: 16px;
    }

    .article-content.show {
      display: block;
    }

    .article-body {
      font-size: 0.93rem;
      line-height: 1.75;
    }

    .article-body p {
      margin: 0 0 12px;
    }

    .article-body a,
    .notice a {
      color: #1b75bc;
    }

    /* Status badges */

    .status {
      display: inline-block;
      flex: 0 0 auto;
      padding: 3px 11px;
      border-radius: 20px;
      color: #fff;
      font-size: 0.72rem;
      font-weight: 700;
      white-space: nowrap;
    }

    .completed {
      background: #6b7280;
    }

    .ongoing {
      background: #1b75bc;
    }

    .new {
      background: #16865c;
    }

    .closing-soon {
      background: #d97706;
    }

    /* Notice box */

    .notice {
      margin-top: 18px;
      padding: 16px 18px;
      background: #eaf4fb;
      border-left: 4px solid #1b75bc;
      font-size: 0.9rem;
    }

    .notice p {
      margin: 0 0 10px;
    }

    .notice p:last-child {
      margin-bottom: 0;
    }

    footer {
      padding: 22px;
      background: #f2f5fe;
      color: #184e4c;
      text-align: center;
      font-size: 0.82rem;
    }

    footer strong {
      display: block;
      margin-bottom: 6px;
      color: #00043a;
      font-size: 0.95rem;
    }

    footer p {
      margin: 8px 0;
    }

    /* Mobile layout */

    @media (max-width: 600px) {
      .newsletter {
        margin: 0;
        border: 0;
      }

      main {
        padding: 0 20px 16px;
      }

      .content-section > h2 {
        margin-left: -16px;
        margin-right: -16px;
      }

      .issue {
        padding: 16px;
        font-size: 1.2rem;
      }

      .article-heading {
        flex-wrap: wrap;
        gap: 10px;
      }

      .article-heading h3 {
        flex: 1 1 100%;
      }

      .dropdown-icon {
        margin-left: auto;
      }
    }
  </style>

</head>

<body>

    <div class="newsletter">

        <img
            class="banner"
            src="${esc(bannerUrl)}"
            alt="Maritime Career Compass banner"
        />

        <p class="issue">
            ${esc(issueTag)}
        </p>

        <main>
            <section class="content-section"
                id="Announcements">

                <h2>Announcements</h2>

                ${announcementsHTML}

            </section>
        </main>

        <footer>
            <strong>Maritime Career Compass</strong>

            <p> 
            This announcement is issued as part of the joint Programme organised
            by the Republic of Singapore Navy (RSN), Maritime and Port Authority
            of Singapore (MPA), Singapore Maritime Officers' Union (SMOU), and
            Singapore Shipping Association (SSA).
        </p>
        </footer>

    </div>

    <script>
        /* Your dropdown JavaScript goes here */
    <\/script>

</body>
<script>
document.querySelectorAll(".article-toggle").forEach((button) => {

    button.addEventListener("click", () => {

        const content = button.nextElementSibling;

        const isOpen = content.classList.toggle("show");

        button.classList.toggle("active", isOpen);

        button.setAttribute("aria-expanded", isOpen);

    });

});
<\/script>
</html>
`;
}
// ---------- parse hand-edited HTML back into state ----------
function parseDocuments(block) {
    const docsEl = block.querySelector('[data-f="docs"]');

    if (!docsEl) return [];

    return Array.from(
        docsEl.querySelectorAll("a")
    ).map((a) => ({
        label: a.textContent?.trim() || "",
        url: a.getAttribute("href") || "",
    }));
}


function parseAnnouncementsItems(doc) {
    return Array.from(doc.querySelectorAll('[data-block="announcements-item"]')).map((block) => {
        const id = block.getAttribute("data-id") || uid();
        const docs = parseDocuments(block);
        const header = block.querySelector('[data-f="header"]')?.textContent.trim() || "";
        const bodyEl = block.querySelector('[data-f="body"]');
        if (bodyEl) convertEmailTablesToBullets(bodyEl);
        const body = bodyEl ? bodyEl.innerHTML.trim() : "";
        const tagField = block.querySelector(`[data-field="announcements-tag-${id}"]`);
        const tag = tagField ? tagField.querySelector("td")?.innerHTML.trim() || null : null;
        const status = block.getAttribute("data-status") || "";
        const statusColor = block.getAttribute("data-status-color") || "";
        const statusCustom = block.getAttribute("data-status-custom") || "";
        return { id, title, body, tag, status, statusColor, statusCustom, isPreset: false, subItems, docs };
    });
}

function parseHtmlToState(htmlStr) {
    const doc = new DOMParser().parseFromString(htmlStr, "text/html");

    const issueTagEl = doc.querySelector('[data-f="issue-tag"]');
    const issueTag = issueTagEl ? issueTagEl.textContent.trim() : "";

    const items = parseItems(doc);


    return {
        issueTag,
        items,

    };
}
function DocumentsField({
    docs = [],
    onChange,
    onAdd,
}) {
    return (
        <Field label="Documents">
            <div className="space-y-2">
                {docs.map((doc, index) => (
                    <div
                        key={index}
                        className="flex gap-2 items-center"
                    >
                        <input
                            className={inputCls}
                            placeholder="Document name"
                            value={doc.label || ""}
                            onChange={(e) =>
                                onChange(
                                    docs.map((d, i) =>
                                        i === index
                                            ? { ...d, label: e.target.value }
                                            : d
                                    )
                                )
                            }
                        />

                        <input
                            className={inputCls}
                            placeholder="Document URL"
                            value={doc.url || ""}
                            onChange={(e) =>
                                onChange(
                                    docs.map((d, i) =>
                                        i === index
                                            ? { ...d, url: e.target.value }
                                            : d
                                    )
                                )
                            }
                        />

                        <button
                            type="button"
                            onClick={() =>
                                onChange(
                                    docs.filter((_, i) => i !== index)
                                )
                            }
                            className="p-1.5 text-red-500 hover:bg-red-50 rounded"
                            title="Remove document"
                        >
                            <Trash2 size={15} />
                        </button>
                    </div>
                ))}

                <button
                    type="button"
                    onClick={onAdd}
                    className="text-xs text-indigo-700 font-medium flex items-center gap-1"
                >
                    <Plus size={13} />
                    Add Document
                </button>
            </div>
        </Field>
    );
}
// ---------- main component ----------

export default function RSNAnnouncements() {
    const [tab, setTab] = useState("announcements");
    const [issueTag, setIssueTag] = useState("Issue 04 | Sep 2026");
    const [items, setItems] = useState(defaultAnnouncements);
    const [loaded, setLoaded] = useState(false);
    const [saveStatus, setSaveStatus] = useState("idle");
    const [copied, setCopied] = useState(false);
    const [rawHtmlEdit, setRawHtmlEdit] = useState(null);
    const [syncMessage, setSyncMessage] = useState(null);
    const [viewingRecordId, setViewingRecordId] = useState(null);
    const { confirmDelete, deleteModal } = useConfirmDelete();
    const [collapsedItem, setCollapsedItem] = useState<Record<string, boolean>>({});
    const [docModalTarget, setDocModalTarget] = useState<{
        type: "Item";
        id: string;
        parentId?: string;
    } | null>(null);


    //fetch
    useEffect(() => {
        (async () => {
            try {
                const res = await fetch("/api/digest?key=rsn-bulletin-data");
                if (res.ok) {
                    const data = await res.json();
                    if (data) {
                        if (data.issueTag) setIssueTag(data.issueTag);
                        if (data.collapsedItem) {
                            setCollapsedItem(data.collapsedItem);
                        }
                        if (data.items) {
                            setItems(
                                data.items.map((it) => makeItem(it))
                            );
                        }
                        if (typeof data.rawHtmlEdit === "string") setRawHtmlEdit(data.rawHtmlEdit);
                    }
                }
            } catch (e) {
                console.error("Failed to load saved Announcements bulletin:", e);
            }
            setLoaded(true);
        })();
    }, []);

    useEffect(() => {
        if (!loaded) return;

        setSaveStatus("saving");

        const t = setTimeout(async () => {
            try {
                const res = await fetch("/api/digest?key=rsn-bulletin-data", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        issueTag,
                        items,
                        collapsedItem,
                        rawHtmlEdit,
                        builtHtml: html,
                    }),
                });

                if (res.ok) {
                    setSaveStatus(`Saved at ${getDateTime()}`);
                } else {
                    setSaveStatus("error");
                }

            } catch (e) {
                console.error("Failed to save Announcements bulletin:", e);
                setSaveStatus("error");
            }
        }, 700);

        return () => clearTimeout(t);
    }, [
        issueTag,
        items,
        collapsedItem,
        rawHtmlEdit,
        loaded,
    ]);

    const toggleCollapsed = (id: string) => {
        setCollapsedItem((prev) => ({
            ...prev,
            [id]: !prev[id],
        }));
    };
    const move = (list, setList, index, dir) => {
        const arr = [...list];
        const target = index + dir;
        if (target < 0 || target >= arr.length) return;
        [arr[index], arr[target]] = [arr[target], arr[index]];
        setList(arr);
    };

    const updateItem = (list, setList, id, patch) => {
        setList(list.map((it) => (it.id === id ? { ...it, ...patch } : it)));
    };
    const handleAddDocs = (newDocs) => {
        if (!docModalTarget) return;

        const { type, id, parentId } = docModalTarget;

        if (type === "Item") {
            setItems(
                items.map((item) =>
                    item.id === id
                        ? {
                            ...item,
                            docs: [...(item.docs || []), ...newDocs],
                        }
                        : item
                )
            );
        }

    };

    const generatedHtml = buildFullHTML({
        issueTag,
        items,
    });
    const isEdited = rawHtmlEdit !== null;
    const html = isEdited ? rawHtmlEdit : generatedHtml;

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(html);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        } catch (e) {
            setCopied(false);
        }
    };

    const handleResetHtml = () => {
        setRawHtmlEdit(null);
        setSyncMessage(null);
    };

    const handleApplyHtmlToFields = () => {
        try {
            const parsed = parseHtmlToState(html);
            const foundAnything =
                parsed.items.length ||
                parsed.issueTag;
            if (!foundAnything) {
                setSyncMessage({
                    type: "error",
                    text: "Couldn't find any recognizable fields in that HTML — the data markers may have been removed or the structure changed too much.",
                });
                return;
            }
            setIssueTag(parsed.issueTag || issueTag);
            setItems(
                parsed.items.map((it) =>
                    makeItem({
                        ...it,
                    })
                )
            );

            setRawHtmlEdit(null);
            setSyncMessage({ type: "success", text: "Fields updated from your HTML edits." });
        } catch (e) {
            setSyncMessage({ type: "error", text: "Couldn't parse that HTML: " + e.message });
        }
    };

    const tabBtn = (key, label, Icon) => (
        <button
            onClick={() => setTab(key)}
            className={`flex items-center gap-1.5 px-3 py-2 text-sm font-medium border-b-2 ${tab === key ? "border-indigo-700 text-indigo-800" : "border-transparent text-gray-500 hover:text-gray-700"
                }`}
        >
            <Icon size={15} />
            {label}
        </button>
    );

    return (
        <div className="min-h-screen bg-gray-100">
            <div className="max-w-4xl mx-auto p-4">
                <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-3">
                        <img
                            src="https://raw.githubusercontent.com/Webster2316/SSA-Digest-Creator/786c7c8a8272d594be20ad4a9e1a159363ce0002/Logo/SSA%20logo.png"
                            alt="SSA Logo"
                            className="h-8 w-auto"
                        />
                        <h1 className="text-xl font-bold text-indigo-900">
                            Announcements Bulletin Builder
                        </h1>
                    </div>

                    <div className="flex items-center gap-1.5 text-xs text-gray-500">
                        {saveStatus === "saving" && (
                            <>
                                <Loader2 size={13} className="animate-spin" />
                                Saving…
                            </>
                        )}
                        {saveStatus.startsWith("Saved at") && (
                            <>
                                <Save size={13} />
                                {saveStatus}
                            </>
                        )}
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 mb-3 p-3">
                    <Field label="Issue tag">
                        <input className={inputCls} value={issueTag} onChange={(e) => setIssueTag(e.target.value)} placeholder="Issue 04 | Sep 2026" />
                    </Field>
                </div>

                {viewingRecordId === null ? (
                    <>
                        <div className="flex items-center justify-between border-b border-gray-200 bg-white rounded-t-lg px-2">
                            <div className="flex">
                                {tabBtn("announcements", "Announcements", BookOpen)}
                                {tabBtn("preview", "Preview & Export", Eye)}
                            </div>
                            <button
                                onClick={() => setViewingRecordId(-1)}
                                className="flex items-center gap-1.5 text-sm text-gray-500 hover:text-indigo-700 px-2"
                            >
                                <Archive size={15} /> Issue Archive
                            </button>
                        </div>

                        <div className="bg-white rounded-b-lg border border-t-0 border-gray-200 p-4">

                            {tab === "announcements" && (
                                <div className="space-y-4">
                                    {items.map((item, i) => (
                                        <div key={item.id} className="border border-gray-200 rounded-lg p-3 bg-gray-50">
                                            <div className="flex justify-between items-center mb-2">
                                                <span className="text-xs font-semibold text-indigo-700">
                                                    {item.title.trim() || `Item ${i + 1} (untitled)`}
                                                    {item.isPreset && <span className="ml-2 text-gray-400 font-normal">(preset)</span>}
                                                </span>
                                                <MoveButtons
                                                    index={i}
                                                    length={items.length}
                                                    onMove={(index, dir) => move(items, setItems, index, dir)}
                                                    onRemove={() =>
                                                        confirmDelete({
                                                            itemType: "announcements item",
                                                            itemName: item.title,
                                                            action: () =>
                                                                setItems((prev) =>
                                                                    prev.filter((x) => x.id !== item.id)
                                                                ),
                                                        })
                                                    }
                                                />
                                            </div>

                                            <Field label="Announcement title">
                                                <input
                                                    className={inputCls}
                                                    value={item.title}
                                                    onChange={(e) =>
                                                        updateItem(items, setItems, item.id, {
                                                            title: e.target.value,
                                                        })
                                                    }
                                                />
                                            </Field>
                                            <StatusBadgePicker
                                                item={item}
                                                onChange={(patch) => updateItem(items, setItems, item.id, patch)}
                                            />
                                            <Field label="Body">
                                                <RichTextEditor
                                                    value={item.body}
                                                    onChange={(htmlVal) => updateItem(items, setItems, item.id, { body: htmlVal })}
                                                />
                                            </Field>
                                            <DocumentsField
                                                docs={item.docs || []}
                                                onChange={(docs) =>
                                                    updateItem(
                                                        items,
                                                        setItems,
                                                        item.id,
                                                        { docs }
                                                    )
                                                }
                                                onAdd={() =>
                                                    setDocModalTarget({
                                                        type: "Item",
                                                        id: item.id,
                                                    })
                                                }
                                            />
                                            <TagBlock
                                                value={item.tag}
                                                onChange={(htmlVal) => updateItem(items, setItems, item.id, { tag: htmlVal })}
                                                color="navy"
                                                label="Add optional tag block"
                                            />


                                        </div>

                                    ))}
                                    <button
                                        onClick={() => setItems([...items, makeItem()])}
                                        className="flex items-center gap-1.5 text-sm text-indigo-700 font-medium hover:text-indigo-900"
                                    >
                                        <Plus size={16} /> Add anouncement item
                                    </button>
                                </div>
                            )}
                            {tab === "preview" && (
                                <div>
                                    <div className="flex flex-wrap items-center gap-2 mb-3">
                                        <button onClick={handleCopy} className="flex items-center gap-1.5 px-3 py-1.5 bg-indigo-800 text-white text-sm rounded font-medium hover:bg-indigo-900">
                                            {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied!" : "Copy HTML"}
                                        </button>
                                        {isEdited && (
                                            <button
                                                onClick={handleApplyHtmlToFields}
                                                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-700 text-white text-sm rounded font-medium hover:bg-emerald-800"
                                            >
                                                <Save size={15} /> Apply HTML changes to fields
                                            </button>
                                        )}
                                        {isEdited && (
                                            <button
                                                onClick={handleResetHtml}
                                                className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-gray-300 text-gray-700 text-sm rounded font-medium hover:bg-gray-50"
                                            >
                                                <RotateCcw size={15} /> Discard edits
                                            </button>
                                        )}
                                    </div>
                                    {isEdited && !syncMessage && (
                                        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded px-2 py-1.5 mb-3">
                                            Showing your manual edits. The Announcements tabs won't reflect this until you click <strong>Apply HTML changes to fields</strong> — text edits inside existing fields sync fine, but new blocks you hand-write from scratch won't be recognized.
                                        </p>
                                    )}
                                    {syncMessage && (
                                        <p className={`text-xs rounded px-2 py-1.5 mb-3 border ${syncMessage.type === "success" ? "text-emerald-700 bg-emerald-50 border-emerald-200" : "text-red-700 bg-red-50 border-red-200"}`}>
                                            {syncMessage.text}
                                        </p>
                                    )}
                                    <p className="text-xs text-gray-500 mb-2">Live preview:</p>
                                    <iframe title="preview" srcDoc={html} className="w-full border border-gray-300 rounded" style={{ height: "500px" }} />
                                    <p className="text-xs text-gray-500 mt-4 mb-2 flex items-center gap-1">
                                        <Code2 size={13} /> Raw HTML (editable — changes here update the preview and copy button above):
                                    </p>
                                    <textarea
                                        className="w-full border border-gray-300 rounded p-2 text-xs font-mono"
                                        style={{ height: "220px" }}
                                        value={html}
                                        onChange={(e) => {
                                            setRawHtmlEdit(e.target.value);
                                            setSyncMessage(null);
                                        }}
                                        spellCheck={false}
                                    />
                                </div>
                            )}
                        </div>
                        <DocumentUploadModal
                            isOpen={docModalTarget !== null}
                            onClose={() => setDocModalTarget(null)}
                            onAdd={handleAddDocs}
                            builderKey="rsn-bulletin-data"
                        />
                        {deleteModal}
                    </>
                ) : viewingRecordId === -1 ? (
                    <div className="bg-white rounded-lg border border-gray-200 p-4">
                        <RecordsPanel builderKey="ai-bulletin-data" onSelect={(id) => setViewingRecordId(id)} />
                        <button onClick={() => setViewingRecordId(null)} className="mt-3 text-sm text-gray-500 hover:text-indigo-700">
                            ← Back to builder
                        </button>
                    </div>
                ) : (
                    <div className="bg-white rounded-lg border border-gray-200 p-4">
                        <RecordViewer recordId={viewingRecordId} onBack={() => setViewingRecordId(null)} />
                    </div>
                )}
            </div>
        </div>
    );
}