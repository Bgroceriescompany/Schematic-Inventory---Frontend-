import { useState, useRef, useEffect } from 'react'
import {
  Bold,
  Italic,
  Underline,
  Strikethrough,
  Baseline,
  Highlighter,
  ListOrdered,
  List,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Link as LinkIcon,
  Image as ImageIcon,
  ChevronDown,
  X,
  Check,
} from 'lucide-react'

// Color palettes for text color and background highlight
const TEXT_COLORS = [
  { name: 'Default Dark', value: '#1e293b' },
  { name: 'Muted Slate', value: '#64748b' },
  { name: 'Theme Green', value: '#77BC1F' },
  { name: 'Emerald', value: '#10b981' },
  { name: 'Sky Blue', value: '#0284c7' },
  { name: 'Indigo', value: '#6366f1' },
  { name: 'Purple', value: '#a855f7' },
  { name: 'Rose Red', value: '#e11d48' },
  { name: 'Amber Orange', value: '#d97706' },
]

const HIGHLIGHT_COLORS = [
  { name: 'None', value: 'transparent' },
  { name: 'Soft Yellow', value: '#fef08a' },
  { name: 'Soft Green', value: '#bbf7d0' },
  { name: 'Soft Blue', value: '#bae6fd' },
  { name: 'Soft Pink', value: '#fbcfe8' },
  { name: 'Soft Amber', value: '#fde68a' },
  { name: 'Soft Violet', value: '#ddd6fe' },
]

const FONT_FAMILIES = [
  { label: 'Sans Serif', value: 'ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif' },
  { label: 'Serif', value: 'Georgia, Cambria, "Times New Roman", Times, serif' },
  { label: 'Monospace', value: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Tahoma', value: 'Tahoma, Verdana, sans-serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
]

const TEXT_STYLES = [
  { label: 'Normal', tag: 'p', className: 'text-sm' },
  { label: 'Heading 1', tag: 'h1', className: 'text-2xl font-black' },
  { label: 'Heading 2', tag: 'h2', className: 'text-xl font-bold' },
  { label: 'Heading 3', tag: 'h3', className: 'text-lg font-bold' },
  { label: 'Subtitle', tag: 'h4', className: 'text-base font-semibold text-slate-500' },
  { label: 'Quote', tag: 'blockquote', className: 'border-l-4 pl-3 italic border-slate-400' },
  { label: 'Code Block', tag: 'pre', className: 'p-2 bg-slate-100 dark:bg-slate-800 font-mono text-xs rounded' },
]

export function RichTextEditor({
  value = '',
  onChange,
  placeholder = 'Insert text here...',
  minHeight = '280px',
  isDark = false,
}) {
  const editorRef = useRef(null)
  const isInternalChangeRef = useRef(false)

  // Dropdown states
  const [selectedFont, setSelectedFont] = useState('Sans Serif')
  const [selectedStyle, setSelectedStyle] = useState('Normal')
  const [showTextColorPicker, setShowTextColorPicker] = useState(false)
  const [showHighlightPicker, setShowHighlightPicker] = useState(false)
  const [currentTextColor, setCurrentTextColor] = useState('#1e293b')
  const [currentHighlightColor, setCurrentHighlightColor] = useState('transparent')

  // Alignment cycling state (left, center, right, justify)
  const [textAlignIndex, setTextAlignIndex] = useState(0)
  const textAlignModes = ['left', 'center', 'right', 'justify']

  // Modals for Link and Image insertion
  const [linkModalOpen, setLinkModalOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('')
  const [imageModalOpen, setImageModalOpen] = useState(false)
  const [imageUrl, setImageUrl] = useState('')

  // Check if editor is empty for placeholder display
  const [isEmpty, setIsEmpty] = useState(!value || value === '<p><br></p>' || value === '<p></p>')

  // Sync incoming value to contentEditable div if changed from outside
  useEffect(() => {
    if (editorRef.current && !isInternalChangeRef.current) {
      if (editorRef.current.innerHTML !== value) {
        editorRef.current.innerHTML = value || ''
      }
      checkIsEmpty()
    }
    isInternalChangeRef.current = false
  }, [value])

  const checkIsEmpty = () => {
    if (!editorRef.current) return
    const text = editorRef.current.innerText?.trim()
    const html = editorRef.current.innerHTML?.trim()
    const empty = !text && (!html || html === '<p><br></p>' || html === '<br>' || html === '<p></p>')
    setIsEmpty(empty)
  }

  const handleInput = () => {
    if (!editorRef.current) return
    isInternalChangeRef.current = true
    const html = editorRef.current.innerHTML
    checkIsEmpty()
    if (onChange) onChange(html)
  }

  // Execute formatting command on contentEditable
  const format = (command, val = null) => {
    if (!editorRef.current) return
    editorRef.current.focus()
    document.execCommand(command, false, val)
    handleInput()
  }

  // Format Bold (B)
  const handleBold = () => format('bold')

  // Format Italic (I)
  const handleItalic = () => format('italic')

  // Format Underline (U)
  const handleUnderline = () => format('underline')

  // Format Strikethrough (S)
  const handleStrikethrough = () => format('strikeThrough')

  // Text Color
  const handleSelectTextColor = (color) => {
    setCurrentTextColor(color)
    format('foreColor', color)
    setShowTextColorPicker(false)
  }

  // Highlight Background Color
  const handleSelectHighlight = (color) => {
    setCurrentHighlightColor(color)
    format('hiliteColor', color)
    setShowHighlightPicker(false)
  }

  // Ordered List
  const handleOrderedList = () => format('insertOrderedList')

  // Unordered List
  const handleUnorderedList = () => format('insertUnorderedList')

  // Text Align cycle: left -> center -> right -> justify
  const handleCycleAlign = () => {
    const nextIndex = (textAlignIndex + 1) % textAlignModes.length
    setTextAlignIndex(nextIndex)
    const mode = textAlignModes[nextIndex]
    if (mode === 'left') format('justifyLeft')
    else if (mode === 'center') format('justifyCenter')
    else if (mode === 'right') format('justifyRight')
    else if (mode === 'justify') format('justifyFull')
  }

  // Insert Link
  const handleConfirmLink = (e) => {
    e?.preventDefault()
    if (linkUrl) {
      format('createLink', linkUrl.startsWith('http') ? linkUrl : 'https://' + linkUrl)
    }
    setLinkUrl('')
    setLinkModalOpen(false)
  }

  // Insert Image
  const handleConfirmImage = (e) => {
    e?.preventDefault()
    if (imageUrl) {
      format('insertImage', imageUrl)
    }
    setImageUrl('')
    setImageModalOpen(false)
  }

  // Font Family selector
  const handleFontChange = (e) => {
    const fontLabel = e.target.value
    setSelectedFont(fontLabel)
    const matched = FONT_FAMILIES.find((f) => f.label === fontLabel)
    if (matched) {
      format('fontName', matched.value)
    }
  }

  // Text Style/Format selector
  const handleStyleChange = (e) => {
    const styleLabel = e.target.value
    setSelectedStyle(styleLabel)
    const matched = TEXT_STYLES.find((s) => s.label === styleLabel)
    if (matched) {
      format('formatBlock', matched.tag)
    }
  }

  // Align icon according to current mode
  const renderAlignIcon = () => {
    const mode = textAlignModes[textAlignIndex]
    if (mode === 'center') return <AlignCenter className="w-4 h-4 text-slate-700 dark:text-slate-200" />
    if (mode === 'right') return <AlignRight className="w-4 h-4 text-slate-700 dark:text-slate-200" />
    if (mode === 'justify') return <AlignJustify className="w-4 h-4 text-slate-700 dark:text-slate-200" />
    return <AlignLeft className="w-4 h-4 text-slate-700 dark:text-slate-200" />
  }

  return (
    <div className="w-full">
      {/* Label: "Message" in a muted brown/gray color above the editor, small font size */}
      <label className="block text-xs font-semibold mb-1.5 text-[#78716c] dark:text-[#a8a29e]">
        Message
      </label>

      {/* Bordered container (light gray border, subtle rounded corners) containing toolbar and text input area */}
      <div className="rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-900 shadow-sm overflow-hidden transition-all focus-within:border-[#77BC1F] focus-within:ring-2 focus-within:ring-[#77BC1F]/20">
        
        {/* TOOLBAR (Top section, separated by a bottom border) */}
        <div className="p-3 bg-white dark:bg-slate-800/60 border-b border-slate-200 dark:border-slate-700/80 space-y-2.5">
          
          {/* ROW 1: Formatting icon buttons in exact order:
              Bold (B), Italic (I), Underline (U), Strikethrough (S), Text Color, Highlight, 
              Ordered List, Unordered List, Text Align, Link icon, Image icon
              Adequate spacing: roughly 12-16px gaps */}
          <div className="flex flex-wrap items-center gap-3 sm:gap-4">
            
            {/* 1. Bold (B) */}
            <button
              type="button"
              onClick={handleBold}
              title="Bold (Ctrl+B)"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Bold className="w-4 h-4" />
            </button>

            {/* 2. Italic (I) */}
            <button
              type="button"
              onClick={handleItalic}
              title="Italic (Ctrl+I)"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Italic className="w-4 h-4" />
            </button>

            {/* 3. Underline (U) */}
            <button
              type="button"
              onClick={handleUnderline}
              title="Underline (Ctrl+U)"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Underline className="w-4 h-4" />
            </button>

            {/* 4. Strikethrough (S) */}
            <button
              type="button"
              onClick={handleStrikethrough}
              title="Strikethrough"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Strikethrough className="w-4 h-4" />
            </button>

            {/* 5. Text Color (A with underline) */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowTextColorPicker(!showTextColorPicker)
                  setShowHighlightPicker(false)
                }}
                title="Text Color"
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors flex flex-col items-center cursor-pointer"
              >
                <Baseline className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                <span
                  className="w-3.5 h-0.5 rounded-full mt-0.5"
                  style={{ backgroundColor: currentTextColor }}
                />
              </button>

              {/* Text Color Popover */}
              {showTextColorPicker && (
                <div className="absolute left-0 top-8 z-30 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl flex flex-col gap-1.5 min-w-[140px]">
                  <span className="text-[10px] font-bold text-slate-400 px-1 uppercase tracking-wider">
                    Text Color
                  </span>
                  <div className="grid grid-cols-5 gap-1">
                    {TEXT_COLORS.map((c) => (
                      <button
                        key={c.value}
                        type="button"
                        onClick={() => handleSelectTextColor(c.value)}
                        title={c.name}
                        className="w-5 h-5 rounded-md border border-slate-300 dark:border-slate-600 transition-transform hover:scale-110 cursor-pointer"
                        style={{ backgroundColor: c.value }}
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 6. Highlight / Background Color */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setShowHighlightPicker(!showHighlightPicker)
                  setShowTextColorPicker(false)
                }}
                title="Highlight Color"
                className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors flex flex-col items-center cursor-pointer"
              >
                <Highlighter className="w-4 h-4 text-slate-700 dark:text-slate-200" />
                <span
                  className="w-3.5 h-0.5 rounded-full mt-0.5"
                  style={{ backgroundColor: currentHighlightColor === 'transparent' ? '#cbd5e1' : currentHighlightColor }}
                />
              </button>

              {/* Highlight Color Popover */}
              {showHighlightPicker && (
                <div className="absolute left-0 top-8 z-30 p-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 shadow-xl flex flex-col gap-1.5 min-w-[140px]">
                  <span className="text-[10px] font-bold text-slate-400 px-1 uppercase tracking-wider">
                    Highlight Color
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {HIGHLIGHT_COLORS.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => handleSelectHighlight(c.value)}
                        title={c.name}
                        className="w-5 h-5 rounded-md border border-slate-300 dark:border-slate-600 transition-transform hover:scale-110 flex items-center justify-center text-[9px] cursor-pointer"
                        style={{ backgroundColor: c.value === 'transparent' ? '#ffffff' : c.value }}
                      >
                        {c.value === 'transparent' ? '✕' : ''}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* 7. Ordered List */}
            <button
              type="button"
              onClick={handleOrderedList}
              title="Numbered List"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ListOrdered className="w-4 h-4" />
            </button>

            {/* 8. Unordered List */}
            <button
              type="button"
              onClick={handleUnorderedList}
              title="Bulleted List"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <List className="w-4 h-4" />
            </button>

            {/* 9. Text Align */}
            <button
              type="button"
              onClick={handleCycleAlign}
              title={`Text Align: ${textAlignModes[textAlignIndex]} (click to cycle)`}
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors cursor-pointer"
            >
              {renderAlignIcon()}
            </button>

            {/* 10. Link/Chain icon */}
            <button
              type="button"
              onClick={() => setLinkModalOpen(true)}
              title="Insert Link"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <LinkIcon className="w-4 h-4" />
            </button>

            {/* 11. Image icon */}
            <button
              type="button"
              onClick={() => setImageModalOpen(true)}
              title="Insert Image"
              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <ImageIcon className="w-4 h-4" />
            </button>
          </div>

          {/* ROW 2: Two dropdown selectors — Font Family (default "Sans Serif") and Text Style/Format (default "Normal"),
              each with a small chevron/caret icon */}
          <div className="flex flex-wrap items-center gap-3 pt-1 border-t border-slate-100 dark:border-slate-700/40">
            {/* Font Family */}
            <div className="relative inline-flex items-center">
              <select
                value={selectedFont}
                onChange={handleFontChange}
                style={{ backgroundImage: 'none' }}
                className="appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md py-1 pl-2.5 pr-7 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-[#77BC1F] cursor-pointer"
              >
                {FONT_FAMILIES.map((f) => (
                  <option key={f.label} value={f.label}>
                    {f.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
            </div>

            {/* Text Style / Format */}
            <div className="relative inline-flex items-center">
              <select
                value={selectedStyle}
                onChange={handleStyleChange}
                style={{ backgroundImage: 'none' }}
                className="appearance-none bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-md py-1 pl-2.5 pr-7 text-xs font-medium text-slate-700 dark:text-slate-200 outline-none focus:border-[#77BC1F] cursor-pointer"
              >
                {TEXT_STYLES.map((s) => (
                  <option key={s.label} value={s.label}>
                    {s.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 pointer-events-none" />
            </div>
          </div>
        </div>

        {/* TEXT AREA (Bottom section):
            Large empty text input area (min-height ~250-300px)
            Placeholder text "Insert text here..." in italic, light gray color, positioned top-left with padding
            White background */}
        <div
          className="relative bg-white dark:bg-slate-900 cursor-text"
          style={{ minHeight }}
          onClick={() => editorRef.current?.focus()}
        >
          {/* Placeholder text in italic, light gray color, positioned top-left with padding */}
          {isEmpty && (
            <div className="absolute top-4 left-4 pointer-events-none italic text-slate-400 dark:text-slate-500 text-sm select-none">
              {placeholder}
            </div>
          )}

          {/* Editable content area */}
          <div
            ref={editorRef}
            contentEditable
            onInput={handleInput}
            onBlur={handleInput}
            onKeyUp={checkIsEmpty}
            className="p-4 outline-none text-sm text-slate-800 dark:text-slate-100 leading-relaxed min-h-[260px] font-sans focus:outline-none"
            style={{ minHeight }}
            spellCheck="true"
          />
        </div>
      </div>

      {/* Link Insertion Modal */}
      {linkModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <LinkIcon className="w-4 h-4 text-[#77BC1F]" />
                Insert Link
              </h4>
              <button
                type="button"
                onClick={() => setLinkModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              placeholder="https://example.com"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-[#77BC1F]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setLinkModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmLink}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#77BC1F] hover:brightness-105 rounded-lg"
              >
                Apply Link
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Insertion Modal */}
      {imageModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in">
          <div className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-[#77BC1F]" />
                Insert Image URL
              </h4>
              <button
                type="button"
                onClick={() => setImageModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <input
              type="text"
              autoFocus
              placeholder="https://example.com/banner.png"
              value={imageUrl}
              onChange={(e) => setImageUrl(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white outline-none focus:border-[#77BC1F]"
            />
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setImageModalOpen(false)}
                className="px-3 py-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImage}
                className="px-3.5 py-1.5 text-xs font-bold text-white bg-[#77BC1F] hover:brightness-105 rounded-lg"
              >
                Insert Image
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default RichTextEditor

