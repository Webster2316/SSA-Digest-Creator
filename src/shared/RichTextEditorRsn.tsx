
import { useEffect, useRef, useState } from "react";
import {
    Unlink,
    Link,
    Palette,
    ImagePlus,
    AlignLeft,
    AlignCenter,
    AlignRight,
    WrapText,
    Trash2,
    Minus,
    Plus,
} from "lucide-react";
import { HexColorPicker } from "react-colorful";

export default function RichTextEditorRsn({ value, onChange }) {
    const ref = useRef<HTMLDivElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const savedRange = useRef<Range | null>(null);
    const selectedImage = useRef<HTMLImageElement | null>(null);

    const [showLinkModal, setShowLinkModal] = useState(false);
    const [linkUrl, setLinkUrl] = useState("");
    const [linkText, setLinkText] = useState("");

    const [showColorPicker, setShowColorPicker] = useState(false);
    const [pickerColor, setPickerColor] = useState("#000000");

    const [imageSelected, setImageSelected] = useState(false);
    const [imageWidth, setImageWidth] = useState(300);

    // Initialise editor
    useEffect(() => {
        if (ref.current && ref.current.innerHTML !== (value || "")) {
            if (document.activeElement !== ref.current) {
                ref.current.innerHTML = value || "";
            }
        }
    }, [value]);

    // ==========================================
    // EDITOR HELPERS
    // ==========================================

    const saveSelection = () => {
        const sel = window.getSelection();

        if (
            sel &&
            sel.rangeCount > 0 &&
            ref.current?.contains(sel.anchorNode)
        ) {
            savedRange.current = sel.getRangeAt(0).cloneRange();
        }
    };

    const restoreSelection = () => {
        const sel = window.getSelection();

        if (savedRange.current && sel) {
            ref.current?.focus();

            sel.removeAllRanges();
            sel.addRange(savedRange.current);
        }
    };

    const updateContent = () => {
        if (ref.current) {
            onChange(ref.current.innerHTML);
        }
    };

    const exec = (cmd, val = null) => {
        ref.current?.focus();

        restoreSelection();

        document.execCommand(cmd, false, val);

        updateContent();
        saveSelection();
    };

    // ==========================================
    // TEXT COLOUR
    // ==========================================

    const setColor = (color) => {
        restoreSelection();

        document.execCommand("foreColor", false, color);

        updateContent();
    };

    const openColorPicker = () => {
        saveSelection();
        setShowColorPicker((prev) => !prev);
    };

    const closeColorPicker = () => {
        setShowColorPicker(false);
        savedRange.current = null;
    };

    // ==========================================
    // TABLE
    // ==========================================

    const insertTable = () => {
        ref.current?.focus();

        restoreSelection();

        const cell =
            'style="border:1px solid #ccc;padding:6px;font-size:13px;"';

        const html = `
            <table style="border-collapse:collapse;width:100%;margin:8px 0;">
                <tbody>
                    <tr>
                        <td ${cell}>Cell</td>
                        <td ${cell}>Cell</td>
                    </tr>
                    <tr>
                        <td ${cell}>Cell</td>
                        <td ${cell}>Cell</td>
                    </tr>
                </tbody>
            </table>
            <p><br></p>
        `;

        document.execCommand("insertHTML", false, html);

        updateContent();
    };

    // ==========================================
    // LINKS
    // ==========================================

    const escapeHtml = (str) => {
        return String(str)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    };

    const normalizeUrl = (url) => {
        let trimmed = url.trim();

        trimmed = trimmed.replace(/^\/+/, "");

        if (
            /^https?:\/\//i.test(trimmed) ||
            /^mailto:/i.test(trimmed) ||
            /^tel:/i.test(trimmed)
        ) {
            return trimmed;
        }

        return `https://${trimmed}`;
    };

    const openLinkModal = () => {
        const sel = window.getSelection();

        saveSelection();

        setLinkText(sel?.toString() || "");
        setLinkUrl("");
        setShowLinkModal(true);
    };

    const insertLink = () => {
        if (!linkUrl.trim()) return;

        const finalUrl = normalizeUrl(linkUrl);
        const text = linkText.trim() || finalUrl;

        restoreSelection();

        const html = `
            <a
                href="${escapeHtml(finalUrl)}"
                target="_blank"
                rel="noopener noreferrer"
                style="color:#1b75bc;text-decoration:underline;font-weight:bold;"
            >${escapeHtml(text)}</a>
        `;

        document.execCommand("insertHTML", false, html);

        updateContent();

        setShowLinkModal(false);
        setLinkUrl("");
        setLinkText("");
        savedRange.current = null;
    };

    // ==========================================
    // IMAGE INSERTION
    // ==========================================

    const insertImage = (src: string) => {
        if (!src) return;

        restoreSelection();

        const html = `
            <img
                src="${src}"
                alt="Inserted image"
                style="
                    width:300px;
                    max-width:100%;
                    height:auto;
                    display:inline-block;
                    vertical-align:middle;
                    margin:8px;
                    cursor:pointer;
                "
            />
        `;

        document.execCommand("insertHTML", false, html);

        updateContent();
        saveSelection();
    };

    // Upload images from computer
    const handleImageUpload = (files: FileList | null) => {
        if (!files) return;

        Array.from(files).forEach((file) => {
            if (!file.type.startsWith("image/")) return;

            const reader = new FileReader();

            reader.onload = () => {
                if (typeof reader.result === "string") {
                    insertImage(reader.result);
                }
            };

            reader.readAsDataURL(file);
        });

        if (fileRef.current) {
            fileRef.current.value = "";
        }
    };

    // ==========================================
    // COPY AND PASTE IMAGES
    // ==========================================

    const handlePaste = (e: React.ClipboardEvent<HTMLDivElement>) => {
        const items = Array.from(e.clipboardData.items);

        const imageItems = items.filter(
            (item) => item.type.startsWith("image/")
        );

        if (imageItems.length > 0) {
            e.preventDefault();

            imageItems.forEach((item) => {
                const file = item.getAsFile();

                if (!file) return;

                const reader = new FileReader();

                reader.onload = () => {
                    if (typeof reader.result === "string") {
                        insertImage(reader.result);
                    }
                };

                reader.readAsDataURL(file);
            });

            return;
        }

        // Allow normal text and HTML pasting
        setTimeout(updateContent, 0);
    };

    // ==========================================
    // DRAG AND DROP IMAGES
    // ==========================================

    const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
        const files = Array.from(e.dataTransfer.files);

        const images = files.filter((file) =>
            file.type.startsWith("image/")
        );

        if (images.length === 0) return;

        e.preventDefault();

        // Place cursor at drop location
        const range = document.caretRangeFromPoint?.(
            e.clientX,
            e.clientY
        );

        if (range && ref.current?.contains(range.startContainer)) {
            const sel = window.getSelection();

            sel?.removeAllRanges();
            sel?.addRange(range);

            savedRange.current = range.cloneRange();
        }

        images.forEach((file) => {
            const reader = new FileReader();

            reader.onload = () => {
                if (typeof reader.result === "string") {
                    insertImage(reader.result);
                }
            };

            reader.readAsDataURL(file);
        });
    };

    // ==========================================
    // IMAGE SELECTION AND POSITIONING
    // ==========================================

    const selectImage = (img: HTMLImageElement) => {
        selectedImage.current = img;

        setImageSelected(true);

        setImageWidth(
            parseInt(img.style.width) ||
            img.width ||
            300
        );
    };

    const updateImageWidth = (width: number) => {
        const img = selectedImage.current;

        if (!img) return;

        const newWidth = Math.max(30, Math.min(width, 2000));

        img.style.width = `${newWidth}px`;
        img.style.height = "auto";

        setImageWidth(newWidth);

        updateContent();
    };

    const setImageAlignment = (alignment: string) => {
        const img = selectedImage.current;

        if (!img) return;

        img.style.float = "none";
        img.style.display = "block";

        img.style.marginTop = "8px";
        img.style.marginBottom = "8px";

        if (alignment === "left") {
            img.style.marginLeft = "0";
            img.style.marginRight = "auto";
        }

        if (alignment === "center") {
            img.style.marginLeft = "auto";
            img.style.marginRight = "auto";
        }

        if (alignment === "right") {
            img.style.marginLeft = "auto";
            img.style.marginRight = "0";
        }

        updateContent();
    };

    // Wrap text around image
    const setImageWrap = (side: "left" | "right") => {
        const img = selectedImage.current;

        if (!img) return;

        img.style.display = "inline";
        img.style.float = side;

        img.style.margin = "8px 16px 8px 0";

        if (side === "right") {
            img.style.margin = "8px 0 8px 16px";
        }

        updateContent();
    };

    const deleteImage = () => {
        selectedImage.current?.remove();

        selectedImage.current = null;
        setImageSelected(false);

        updateContent();
    };

    // ==========================================
    // TOOLBAR
    // ==========================================

    const btn =
        "px-2 py-1 text-xs border border-gray-300 rounded bg-white hover:bg-gray-100 text-gray-700 flex items-center gap-1";

    return (
        <>
            <div className="border border-gray-300 rounded overflow-hidden">

                {/* TEXT TOOLBAR */}

                <div className="flex flex-wrap gap-1 border-b border-gray-200 p-1.5 bg-gray-50">

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => exec("bold")}
                        className={btn + " font-bold"}
                    >
                        B
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => exec("italic")}
                        className={btn + " italic"}
                    >
                        I
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => exec("underline")}
                        className={btn + " underline"}
                    >
                        U
                    </button>

                    {/* COLOUR */}

                    <div className="relative">
                        <button
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={openColorPicker}
                            className={btn}
                        >
                            <Palette size={14} />
                        </button>

                        {showColorPicker && (
                            <div className="absolute z-50 mt-1 flex flex-col gap-2 rounded border border-gray-200 bg-white p-2 shadow-lg w-40">

                                <div className="flex flex-wrap gap-1">
                                    {[
                                        "#000000",
                                        "#1b75bc",
                                        "#e11d48",
                                        "#16a34a",
                                        "#f59e0b",
                                        "#7c3aed",
                                        "#374151",
                                        "#ffffff"
                                    ].map((c) => (
                                        <button
                                            key={c}
                                            type="button"
                                            onMouseDown={(e) => e.preventDefault()}
                                            onClick={() => {
                                                setColor(c);
                                                closeColorPicker();
                                            }}
                                            className="h-5 w-5 rounded-full border border-gray-300"
                                            style={{ backgroundColor: c }}
                                            title={c}
                                        />
                                    ))}
                                </div>

                                <HexColorPicker
                                    color={pickerColor}
                                    onChange={(c) => {
                                        setPickerColor(c);
                                        setColor(c);
                                    }}
                                    style={{ width: "100%", height: 120 }}
                                />

                                <button
                                    type="button"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={closeColorPicker}
                                    className="px-2 py-1 text-xs rounded bg-indigo-700 text-white"
                                >
                                    Done
                                </button>
                            </div>
                        )}
                    </div>

                    {/* LISTS */}

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => exec("insertUnorderedList")}
                        className={btn}
                    >
                        • List
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => exec("insertOrderedList")}
                        className={btn}
                    >
                        1. List
                    </button>

                    {/* TABLE */}

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={insertTable}
                        className={btn}
                    >
                        Table
                    </button>

                    {/* LINKS */}

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={openLinkModal}
                        className={btn}
                    >
                        <Link size={14} />
                    </button>

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => exec("unlink")}
                        className={btn}
                    >
                        <Unlink size={14} />
                    </button>

                    {/* IMAGE UPLOAD */}

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => fileRef.current?.click()}
                        className={btn}
                    >
                        <ImagePlus size={14} />
                        Image
                    </button>

                    <input
                        ref={fileRef}
                        type="file"
                        accept="image/*"
                        multiple
                        hidden
                        onChange={(e) => handleImageUpload(e.target.files)}
                    />

                    {/* CLEAR FORMATTING */}

                    <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => exec("removeFormat")}
                        className={btn}
                    >
                        Clear
                    </button>
                </div>

                {/* IMAGE TOOLBAR */}

                {imageSelected && (
                    <div className="flex flex-wrap items-center gap-2 border-b border-indigo-200 bg-indigo-50 p-2">

                        <span className="text-xs font-semibold text-indigo-800">
                            Image:
                        </span>

                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                className={btn}
                                onClick={() => updateImageWidth(imageWidth - 20)}
                            >
                                <Minus size={12} />
                            </button>

                            <input
                                type="number"
                                min="30"
                                max="2000"
                                value={imageWidth}
                                onChange={(e) =>
                                    updateImageWidth(Number(e.target.value))
                                }
                                className="w-16 rounded border border-gray-300 px-1 py-1 text-xs"
                            />

                            <span className="text-xs text-gray-500">px</span>

                            <button
                                type="button"
                                className={btn}
                                onClick={() => updateImageWidth(imageWidth + 20)}
                            >
                                <Plus size={12} />
                            </button>
                        </div>

                        <div className="h-5 border-l border-indigo-200" />

                        <button
                            type="button"
                            className={btn}
                            title="Align left"
                            onClick={() => setImageAlignment("left")}
                        >
                            <AlignLeft size={14} />
                        </button>

                        <button
                            type="button"
                            className={btn}
                            title="Centre"
                            onClick={() => setImageAlignment("center")}
                        >
                            <AlignCenter size={14} />
                        </button>

                        <button
                            type="button"
                            className={btn}
                            title="Align right"
                            onClick={() => setImageAlignment("right")}
                        >
                            <AlignRight size={14} />
                        </button>

                        <button
                            type="button"
                            className={btn}
                            title="Wrap text left"
                            onClick={() => setImageWrap("left")}
                        >
                            <WrapText size={14} />
                            Left wrap
                        </button>

                        <button
                            type="button"
                            className={btn}
                            title="Wrap text right"
                            onClick={() => setImageWrap("right")}
                        >
                            <WrapText size={14} />
                            Right wrap
                        </button>

                        <button
                            type="button"
                            className={btn + " text-red-600"}
                            onClick={deleteImage}
                            title="Delete image"
                        >
                            <Trash2 size={14} />
                        </button>
                    </div>
                )}

                {/* EDITABLE AREA */}

                <div
                    ref={ref}
                    contentEditable
                    suppressContentEditableWarning
                    onInput={(e) => {
                        setImageSelected(false);
                        selectedImage.current = null;
                        onChange(e.currentTarget.innerHTML);
                    }}
                    onPaste={handlePaste}
                    onDrop={handleDrop}
                    onDragOver={(e) => {
                        if (
                            Array.from(e.dataTransfer.types).includes("Files")
                        ) {
                            e.preventDefault();
                        }
                    }}
                    onClick={(e) => {
                        const target = e.target as HTMLElement;

                        if (target.tagName === "IMG") {
                            selectImage(target as HTMLImageElement);
                        } else {
                            setImageSelected(false);
                            selectedImage.current = null;
                        }
                    }}
                    onKeyDown={(e) => {
                        if (
                            (e.key === "Delete" || e.key === "Backspace") &&
                            selectedImage.current
                        ) {
                            const sel = window.getSelection();

                            if (
                                sel?.isCollapsed &&
                                selectedImage.current.parentElement
                            ) {
                                e.preventDefault();
                                deleteImage();
                            }
                        }
                    }}
                    className="p-3 text-sm focus:outline-none overflow-hidden"
                    style={{
                        minHeight: "150px",
                        color: "#222",
                        lineHeight: "1.6",
                    }}
                />

                <style>{`
                    [contenteditable] img {
                        max-width: 100%;
                        height: auto;
                        cursor: pointer;
                    }

                    [contenteditable] img:focus {
                        outline: 2px solid #4f46e5;
                    }

                    [contenteditable] p {
                        margin: 0 0 10px;
                    }

                    [contenteditable] table {
                        max-width: 100%;
                    }
                `}</style>
            </div>

            {/* LINK MODAL */}

            {showLinkModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30">

                    <div className="w-full max-w-sm rounded-lg bg-white p-4 shadow-xl border border-gray-200">

                        <h3 className="text-sm font-semibold text-gray-800 mb-4">
                            Insert Link
                        </h3>

                        <div className="space-y-3">

                            <div>
                                <label className="block text-xs font-medium text-gray-600 mb-1">
                                    Text to display
                                </label>

                                <input
                                    type="text"
                                    value={linkText}
                                    onChange={(e) => setLinkText(e.target.value)}
                                    placeholder="Link text"
                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                />
                            </div>

                            <div>
                                <label className="block text-xs font-medium text-gray-600 mb-1">
                                    URL
                                </label>

                                <input
                                    type="url"
                                    value={linkUrl}
                                    onChange={(e) => setLinkUrl(e.target.value)}
                                    placeholder="https://example.com"
                                    autoFocus
                                    className="w-full rounded border border-gray-300 px-3 py-2 text-sm"
                                />
                            </div>
                        </div>

                        <div className="flex justify-end gap-2 mt-4">

                            <button
                                type="button"
                                onClick={() => setShowLinkModal(false)}
                                className="px-3 py-1.5 text-sm rounded border border-gray-300 text-gray-700"
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                onClick={insertLink}
                                className="px-3 py-1.5 text-sm rounded bg-indigo-700 text-white"
                            >
                                Insert Link
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
