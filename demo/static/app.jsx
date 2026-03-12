// Eurofins ASM Agent – React UI  (Round 4)
// Changes: 3-column layout, inline-editable drafts, per-draft reasoning (i), simplified flag/forward.

const { useState, useEffect, useRef, useCallback } = React;
const AUTH_SESSION_KEY = 'asm_demo_session';

// =============================
// DESIGN TOKENS
// =============================

const C = {
  brand:        '#003883',   // Eurofins blue
  brandDark:    '#002660',
  brandLight:   '#E8EDF6',
  accent:       '#EE7D11',   // Eurofins orange
  accentDark:   '#C96A0D',
  accentLight:  '#FEF0E3',
  white:        '#FFFFFF',
  bgApp:        '#F3F4F6',
  border:       '#E5E7EB',
  textPrimary:  '#111827',
  textSecondary:'#6B7280',
  textTertiary: '#9CA3AF',
  error:        '#DC2626',
  warning:      '#D97706',
  info:         '#2563EB',
};

const S = {
  body: {
    backgroundColor: C.bgApp,
    color: C.textPrimary,
    height: '100vh',
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    margin: 0,
    padding: 0,
  },
  header: {
    backgroundColor: C.brand,
    color: 'white',
    height: '52px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: '0 20px',
    flexShrink: 0,
  },
  brand: {
    fontSize: '16px',
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    letterSpacing: '-0.3px',
  },
  headerRight: {
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '13px',
    color: 'rgba(255,255,255,0.85)',
  },
  // Main layout: sidebar fixed + flex container for resizable center/right
  mainOuter: {
    display: 'flex',
    flex: 1,
    overflow: 'hidden',
  },
  // Sidebar
  sidebar: {
    width: '332px',
    flexShrink: 0,
    background: C.white,
    borderRight: `1px solid ${C.border}`,
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    overflow: 'hidden',
  },
  sidebarHeader: {
    padding: '12px',
    borderBottom: `1px solid ${C.border}`,
    display: 'flex',
    flexDirection: 'column',
    gap: '8px',
  },
  sidebarActions: { display: 'flex', gap: '6px' },
  searchInput: {
    flex: 1,
    backgroundColor: C.bgApp,
    border: `1px solid ${C.border}`,
    borderRadius: '6px',
    padding: '7px 10px',
    fontSize: '13px',
    color: C.textPrimary,
    outline: 'none',
  },
  composeBtn: {
    backgroundColor: C.accent,
    color: 'white',
    border: 'none',
    borderRadius: '6px',
    padding: '7px 12px',
    fontSize: '12px',
    fontWeight: 600,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
  },
  folderBtn: {
    backgroundColor: 'white',
    color: C.textSecondary,
    border: `1px solid ${C.border}`,
    borderRadius: '6px',
    padding: '7px 10px',
    fontSize: '12px',
    fontWeight: 500,
    cursor: 'pointer',
    whiteSpace: 'nowrap',
    title: 'Import from folder',
  },
  filterTabs: {
    display: 'flex',
    borderBottom: `1px solid ${C.border}`,
    gap: '6px',
    paddingBottom: '2px',
    overflowX: 'auto',
  },
  filterTab: (active) => ({
    padding: '7px 10px',
    fontSize: '11px',
    minHeight: '34px',
    minWidth: '76px',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    gap: '6px',
    color: active ? C.brand : C.textSecondary,
    cursor: 'pointer',
    border: `1px solid ${active ? '#C8D6EA' : C.border}`,
    borderBottom: `1px solid ${active ? '#C8D6EA' : C.border}`,
    borderRadius: '999px',
    background: active ? C.brandLight : C.white,
    fontWeight: active ? 600 : 400,
    transition: 'all 0.15s',
    whiteSpace: 'nowrap',
    flexShrink: 0,
  }),
  scrollArea: { flex: 1, overflowY: 'auto' },
  emailItem: (selected, hovered) => ({
    padding: '12px 14px',
    borderBottom: `1px solid ${C.border}`,
    cursor: 'pointer',
    backgroundColor: selected ? C.brandLight : hovered ? '#F9FAFB' : 'white',
    borderLeft: selected ? `3px solid ${C.brand}` : '3px solid transparent',
    transition: 'background 0.12s',
  }),
  emailItemRow: { display: 'flex', justifyContent: 'space-between', marginBottom: '3px' },
  emailSender: (unread) => ({ fontWeight: unread ? 700 : 500, fontSize: '13px', color: C.textPrimary }),
  emailTime: { fontSize: '11px', color: C.textTertiary, flexShrink: 0, marginLeft: '6px' },
  emailSubject: (unread) => ({
    fontSize: '12px',
    color: unread ? C.textPrimary : C.textSecondary,
    fontWeight: unread ? 600 : 400,
    marginBottom: '2px',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
  }),
  emailPreview: {
    fontSize: '11px',
    color: C.textTertiary,
    lineHeight: 1.4,
    display: '-webkit-box',
    WebkitLineClamp: 2,
    WebkitBoxOrient: 'vertical',
    overflow: 'hidden',
  },
  unreadDot: {
    width: '7px', height: '7px', borderRadius: '50%',
    backgroundColor: C.accent, flexShrink: 0, marginTop: '3px',
  },
  dropZone: (active) => ({
    margin: '8px',
    padding: '12px',
    border: `2px dashed ${active ? C.brand : C.border}`,
    borderRadius: '8px',
    backgroundColor: active ? C.brandLight : '#FAFAFA',
    textAlign: 'center',
    fontSize: '12px',
    color: active ? C.brand : C.textTertiary,
    cursor: 'default',
    transition: 'all 0.15s',
    userSelect: 'none',
  }),
  // Resizable panels container
  resizableContainer: {
    display: 'flex',
    flex: 1,
    overflow: 'hidden',
    position: 'relative',
  },
  divider: {
    width: '5px',
    flexShrink: 0,
    backgroundColor: C.border,
    cursor: 'col-resize',
    transition: 'background 0.15s',
    zIndex: 10,
  },
  dividerHovered: {
    width: '5px',
    flexShrink: 0,
    backgroundColor: C.brand,
    cursor: 'col-resize',
    zIndex: 10,
  },
  // Center panel
  centerPanel: {
    background: 'white',
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    overflow: 'hidden',
    flexShrink: 0,
  },
  emailDetailHeader: {
    padding: '20px 24px 16px',
    borderBottom: `1px solid ${C.border}`,
    flexShrink: 0,
  },
  detailSubject: { fontSize: '17px', fontWeight: 600, marginBottom: '12px', color: C.textPrimary },
  detailMeta: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' },
  senderInfo: { display: 'flex', gap: '12px', alignItems: 'center' },
  avatar: {
    width: '34px', height: '34px', borderRadius: '50%',
    backgroundColor: C.bgApp, border: `1px solid ${C.border}`,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: '12px', fontWeight: 700, color: C.brand, flexShrink: 0,
  },
  emailBody: {
    padding: '20px 24px',
    fontSize: '14px',
    lineHeight: 1.65,
    color: C.textPrimary,
    flex: 1,
    overflowY: 'auto',
  },
  threadContainer: {
    flex: 1,
    overflowY: 'auto',
    display: 'flex',
    flexDirection: 'column',
  },
  threadMessage: (isReply) => ({
    padding: '16px 24px',
    borderBottom: `1px solid ${C.border}`,
    backgroundColor: isReply ? C.brandLight : 'white',
  }),
  threadMeta: {
    display: 'flex',
    alignItems: 'center',
    gap: '10px',
    marginBottom: '10px',
  },
  threadAvatar: (isReply) => ({
    width: '30px', height: '30px', borderRadius: '50%',
    backgroundColor: isReply ? C.brand : C.bgApp,
    border: `1px solid ${isReply ? C.brand : C.border}`,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: '11px', fontWeight: 700,
    color: isReply ? 'white' : C.brand,
    flexShrink: 0,
  }),
  threadSender: {
    fontWeight: 600, fontSize: '13px', color: C.textPrimary,
  },
  threadTime: {
    fontSize: '11px', color: C.textTertiary, marginLeft: 'auto',
  },
  threadBody: {
    fontSize: '13px', lineHeight: 1.65, color: C.textPrimary,
  },
  detailActions: {
    padding: '14px 24px',
    borderTop: `1px solid ${C.border}`,
    display: 'flex',
    gap: '8px',
    flexShrink: 0,
    alignItems: 'center',
  },
  // Draft panel (replaces old right panel)
  draftPanel: {
    backgroundColor: C.bgApp,
    display: 'flex',
    flexDirection: 'column',
    height: '100%',
    overflow: 'hidden',
    flexShrink: 0,
  },
  draftPanelHeader: {
    background: 'white',
    padding: '10px 12px',
    borderBottom: `1px solid ${C.border}`,
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexShrink: 0,
  },
  draftPanelTitle: {
    fontSize: '12px', fontWeight: 600, color: C.textPrimary,
    display: 'flex', alignItems: 'center', gap: '6px',
  },
  workspaceArea: {
    padding: '14px',
    display: 'flex',
    flexDirection: 'column',
    gap: '12px',
    overflowY: 'auto',
    flex: 1,
  },
  card: (dimmed) => ({
    background: 'white',
    border: `1px solid ${C.border}`,
    borderRadius: '10px',
    padding: '14px',
    boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
    opacity: dimmed ? 0.45 : 1,
    transition: 'opacity 0.2s',
  }),
  cardHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' },
  cardLabel: (color) => ({
    fontSize: '11px', fontWeight: 700, color: color || C.accent,
    display: 'flex', alignItems: 'center', gap: '5px',
    textTransform: 'uppercase', letterSpacing: '0.5px',
  }),
  // Draft preview: no clamp, scrollable
  cardPreview: {
    fontSize: '13px',
    color: C.textPrimary,
    lineHeight: 1.6,
    marginBottom: '10px',
    whiteSpace: 'pre-wrap',
    maxHeight: '380px',
    overflowY: 'auto',
  },
  cardActions: { display: 'flex', gap: '6px', alignItems: 'center' },
  actionBar: {
    background: 'white',
    padding: '12px 14px',
    borderTop: `1px solid ${C.border}`,
    display: 'flex',
    gap: '8px',
    flexShrink: 0,
  },
  btnPrimary: (hovered) => ({
    padding: '8px 16px', borderRadius: '6px', fontSize: '13px', fontWeight: 600,
    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px',
    backgroundColor: hovered ? C.brandDark : C.brand,
    color: 'white', border: 'none', transition: 'background 0.15s',
  }),
  btnSecondary: (hovered) => ({
    padding: '8px 14px', borderRadius: '6px', fontSize: '13px', fontWeight: 500,
    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px',
    backgroundColor: hovered ? C.bgApp : 'white',
    border: `1px solid ${C.border}`, color: C.textPrimary, transition: 'background 0.15s',
  }),
  btnSmall: (active, color) => ({
    padding: '4px 8px', borderRadius: '5px', fontSize: '12px', fontWeight: 500,
    cursor: 'pointer',
    border: `1px solid ${active ? color || C.brand : C.border}`,
    backgroundColor: active ? (color ? color + '18' : C.brandLight) : 'white',
    color: active ? (color || C.brand) : C.textSecondary,
    transition: 'all 0.15s',
  }),
  btnWarning: (hovered) => ({
    padding: '7px 12px', borderRadius: '6px', fontSize: '12px', fontWeight: 500,
    cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '5px',
    backgroundColor: hovered ? '#FEF3C7' : 'white',
    border: `1px solid ${C.warning}`, color: C.warning, transition: 'background 0.15s',
  }),
  emptyState: {
    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
    flex: 1, color: C.textTertiary, gap: '8px', padding: '32px', textAlign: 'center',
  },
  modalOverlay: {
    position: 'fixed', inset: 0, backgroundColor: 'rgba(0,0,0,0.35)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 300,
  },
  modal: {
    background: 'white', borderRadius: '12px', padding: '24px',
    width: '500px', maxWidth: '92vw',
    boxShadow: '0 20px 40px rgba(0,0,0,0.15)',
    display: 'flex', flexDirection: 'column', gap: '14px',
  },
  modalTitle: { fontSize: '16px', fontWeight: 700, color: C.textPrimary },
  input: {
    width: '100%', border: `1px solid ${C.border}`, borderRadius: '6px',
    padding: '8px 10px', fontSize: '13px', color: C.textPrimary,
    outline: 'none', boxSizing: 'border-box',
  },
  select: {
    width: '100%', border: `1px solid ${C.border}`, borderRadius: '6px',
    padding: '8px 10px', fontSize: '13px', color: C.textPrimary,
    outline: 'none', boxSizing: 'border-box', backgroundColor: 'white',
  },
  label: { fontSize: '12px', fontWeight: 600, color: C.textSecondary, marginBottom: '4px', display: 'block' },
  toast: (visible, color) => ({
    position: 'fixed', top: visible ? '24px' : '0px', left: '50%',
    transform: 'translateX(-50%)',
    background: color || C.brand,
    color: 'white', padding: '10px 18px', borderRadius: '8px',
    fontSize: '13px', fontWeight: 500,
    boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
    display: 'flex', alignItems: 'center', gap: '8px',
    opacity: visible ? 1 : 0, pointerEvents: 'none',
    transition: 'opacity 0.3s, top 0.3s', zIndex: 400,
  }),
  reasoningBox: {
    background: '#F9FAFB', border: `1px solid ${C.border}`,
    borderRadius: '8px', padding: '10px 12px',
    fontSize: '12px', color: C.textSecondary, lineHeight: 1.5,
  },
  notesToggle: {
    display: 'flex', alignItems: 'center', gap: '6px',
    fontSize: '12px', color: C.textSecondary, cursor: 'pointer',
    padding: '6px 0',
  },
  notesTextarea: {
    width: '100%', border: `1px solid ${C.border}`, borderRadius: '6px',
    padding: '8px 10px', fontSize: '13px', color: C.textPrimary,
    resize: 'vertical', minHeight: '72px', fontFamily: 'inherit',
    outline: 'none', boxSizing: 'border-box',
  },
};

// =============================
// PLAIN TEXT → HTML (auto-link URLs)
// =============================

function plaintextToHtml(text) {
  if (!text) return '';
  // Escape HTML entities first
  const escaped = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  // Auto-link http(s) URLs
  const linked = escaped.replace(
    /(https?:\/\/[^\s<>"]+)/g,
    '<a href="$1" target="_blank" rel="noopener noreferrer" style="color:#003883">$1</a>'
  );
  // Preserve line breaks
  return linked.replace(/\n/g, '<br>');
}

// =============================
// MARKDOWN → HTML
// =============================

function markdownToHtml(md) {
  if (!md) return '';
  let html = md;

  // Bold and italic
  html = html.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*\n]+?)\*/g, '<em>$1</em>');

  // Headings
  html = html.replace(/^#### (.+)$/gm, '<h4 style="margin:8px 0 4px;font-size:13px">$1</h4>');
  html = html.replace(/^### (.+)$/gm, '<h3 style="margin:10px 0 4px;font-size:14px">$1</h3>');
  html = html.replace(/^## (.+)$/gm, '<h2 style="margin:12px 0 6px;font-size:15px">$1</h2>');
  html = html.replace(/^# (.+)$/gm, '<h1 style="margin:14px 0 8px;font-size:16px">$1</h1>');

  // Horizontal rule
  html = html.replace(/^---+$/gm, '<hr style="border:none;border-top:1px solid #E5E7EB;margin:12px 0"/>');

  // Bullet lists — collect consecutive li items
  html = html.replace(/((?:^[*-] .+\n?)+)/gm, (block) => {
    const items = block.trim().split('\n').map(l => `<li>${l.replace(/^[*-] /, '')}</li>`).join('');
    return `<ul style="margin:6px 0;padding-left:20px">${items}</ul>`;
  });

  // Numbered lists
  html = html.replace(/((?:^\d+\. .+\n?)+)/gm, (block) => {
    const items = block.trim().split('\n').map(l => `<li>${l.replace(/^\d+\. /, '')}</li>`).join('');
    return `<ol style="margin:6px 0;padding-left:20px">${items}</ol>`;
  });

  // Tables (basic: | col | col |)
  html = html.replace(/((?:^\|.+\|\n?)+)/gm, (block) => {
    const rows = block.trim().split('\n').filter(r => !/^\|[-:| ]+\|$/.test(r.trim()));
    if (rows.length === 0) return block;
    const tableRows = rows.map((row, i) => {
      const cells = row.split('|').filter((_, idx) => idx > 0 && idx < row.split('|').length - 1);
      const tag = i === 0 ? 'th' : 'td';
      const cellsHtml = cells.map(c => `<${tag} style="border:1px solid #E5E7EB;padding:5px 10px;text-align:left">${c.trim()}</${tag}>`).join('');
      return `<tr>${cellsHtml}</tr>`;
    }).join('');
    return `<table style="border-collapse:collapse;width:100%;margin:8px 0;font-size:13px">${tableRows}</table>`;
  });

  // Paragraphs: double newlines → <br><br>
  html = html.replace(/\n{2,}/g, '<br><br>');
  html = html.replace(/\n/g, '<br>');

  return html;
}

// =============================
// SAMPLE EMAILS (empty – real emails come from Graph mailbox)
// =============================

const SAMPLE_EMAILS = [];

// =============================
// ICONS
// =============================

const IconSend    = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>;
const IconStar    = ({ size = 14 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z"/></svg>;
const IconCheck   = ({ color }) => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke={color || C.brand} strokeWidth="3"><polyline points="20 6 9 17 4 12"/></svg>;
const IconEdit    = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>;
const IconFlag    = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><line x1="4" y1="22" x2="4" y2="15"/></svg>;
const IconNote    = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>;
const IconChevron = ({ open }) => <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" style={{ transform: open ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }}><polyline points="6 9 12 15 18 9"/></svg>;
const IconFolder  = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"/></svg>;
const IconArrow   = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>;
const IconInfo    = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>;
const IconPaperclip = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.49"/></svg>;
const IconForward  = () => <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="15 17 20 12 15 7"/><path d="M4 18v-2a4 4 0 0 1 4-4h12"/></svg>;

// =============================
// TOAST
// =============================

const Toast = ({ visible, message, color }) => (
  <div style={S.toast(visible, color)}>
    <IconCheck color="white" />
    {message || 'Email sent & moved to Processed'}
  </div>
);

// =============================
// COMPOSE MODAL
// =============================

const ComposeModal = ({ onClose, onSubmit }) => {
  const [sender, setSender]   = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody]       = useState('');
  const [btnHov, setBtnHov]   = useState(false);

  return (
    <div style={S.modalOverlay} onClick={onClose}>
      <div style={S.modal} onClick={e => e.stopPropagation()}>
        <div style={S.modalTitle}>Compose Test Email</div>
        <div><label style={S.label}>Sender name</label>
          <input style={S.input} value={sender} onChange={e => setSender(e.target.value)} placeholder="e.g. Jan de Vries" /></div>
        <div><label style={S.label}>Subject</label>
          <input style={S.input} value={subject} onChange={e => setSubject(e.target.value)} placeholder="e.g. Question about PFAS limits" /></div>
        <div><label style={S.label}>Email body</label>
          <textarea style={{ ...S.notesTextarea, minHeight: '130px' }} value={body} onChange={e => setBody(e.target.value)} placeholder="Paste or type the customer email here…" /></div>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <button style={S.btnSecondary(false)} onClick={onClose}>Cancel</button>
          <button style={S.btnPrimary(btnHov)} onClick={() => { if (!body.trim()) return; onSubmit({ sender: sender || 'Unknown', subject: subject || '(no subject)', body }); onClose(); }}
            onMouseEnter={() => setBtnHov(true)} onMouseLeave={() => setBtnHov(false)}>
            Send to Agent
          </button>
        </div>
      </div>
    </div>
  );
};

// =============================
// FOLDER IMPORT MODAL
// =============================

const FolderImportModal = ({ onClose, onImport }) => {
  const [folderPath, setFolderPath] = useState('');
  const [loading, setLoading]       = useState(false);
  const [btnHov, setBtnHov]         = useState(false);

  const handleLoad = async () => {
    if (!folderPath.trim()) return;
    setLoading(true);
    try {
      // Set the folder on the server
      await fetch('/api/watch-folder/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: folderPath.trim() }),
      });
      // Fetch emails from the folder
      const res = await fetch('/api/watch-folder');
      const data = await res.json();
      if (data.error && data.emails.length === 0) {
        alert(data.error);
        setLoading(false);
        return;
      }
      onImport(data.emails || [], folderPath.trim());
      onClose();
    } catch (err) {
      alert('Failed to load folder: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={S.modalOverlay} onClick={onClose}>
      <div style={S.modal} onClick={e => e.stopPropagation()}>
        <div style={S.modalTitle}><IconFolder /> Import emails from folder</div>
        <div style={{ fontSize: '13px', color: C.textSecondary }}>
          Paste the full path to a folder containing <strong>.msg</strong> or <strong>.eml</strong> files.
          New files dropped into this folder will auto-appear every 10 seconds.
        </div>
        <div>
          <label style={S.label}>Folder path</label>
          <input style={S.input} value={folderPath} onChange={e => setFolderPath(e.target.value)}
            placeholder="e.g. C:\Users\you\Desktop\inbox" />
        </div>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <button style={S.btnSecondary(false)} onClick={onClose}>Cancel</button>
          <button style={S.btnPrimary(btnHov)} disabled={loading}
            onClick={handleLoad}
            onMouseEnter={() => setBtnHov(true)} onMouseLeave={() => setBtnHov(false)}>
            {loading ? 'Loading…' : 'Load Emails'}
          </button>
        </div>
      </div>
    </div>
  );
};

// =============================
// FORWARD MODAL
// =============================

const ForwardModal = ({ email, onClose, onSend }) => {
  const [forwardTo, setForwardTo] = useState('');
  const [forwardCc, setForwardCc] = useState('');
  const [showCc, setShowCc] = useState(false);
  const [message, setMessage] = useState('');
  const [attachments, setAttachments] = useState([]);
  const [moveToProcessed, setMoveToProcessed] = useState(false);
  const [btnHov, setBtnHov] = useState(false);
  const fileInputRef = useRef(null);

  const handleFiles = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result.split(',')[1];
        setAttachments(prev => [...prev, { name: file.name, mime: file.type || 'application/octet-stream', data: base64, size: file.size }]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleSend = () => {
    if (!forwardTo.trim()) return;
    onSend(forwardTo.trim(), forwardCc.trim(), message, attachments, moveToProcessed);
  };

  return (
    <div style={S.modalOverlay} onClick={onClose}>
      <div style={{ ...S.modal, width: '560px' }} onClick={e => e.stopPropagation()}>
        <div style={S.modalTitle}><IconForward /> Forward Email</div>
        <div style={{ fontSize: '12px', color: C.textSecondary, marginBottom: '-4px' }}>
          Original: <strong>{email.subject}</strong> from {email.sender}
        </div>
        <div>
          <label style={S.label}>Forward to *</label>
          <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
            <input style={{ ...S.input, flex: 1 }} value={forwardTo} onChange={e => setForwardTo(e.target.value)}
              placeholder="recipient@example.com" />
            {!showCc && (
              <button style={{ ...S.btnSmall(false), fontSize: '11px', flexShrink: 0 }} onClick={() => setShowCc(true)}>+CC</button>
            )}
          </div>
        </div>
        {showCc && (
          <div>
            <label style={S.label}>CC</label>
            <input style={S.input} value={forwardCc} onChange={e => setForwardCc(e.target.value)}
              placeholder="cc@example.com" />
          </div>
        )}
        <div>
          <label style={S.label}>Additional message (optional)</label>
          <textarea style={{ ...S.notesTextarea, minHeight: '80px' }} value={message} onChange={e => setMessage(e.target.value)}
            placeholder="Add a note to the forwarded email…" />
        </div>
        {/* Attachments */}
        <div>
          <label style={S.label}>Attachments</label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
            <button style={{ ...S.btnSmall(false), fontSize: '11px', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
              onClick={() => fileInputRef.current?.click()}>
              <IconPaperclip /> Attach file
            </button>
            <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }} onChange={handleFiles} />
            {attachments.map((att, i) => (
              <span key={i} style={{
                display: 'inline-flex', alignItems: 'center', gap: '3px',
                padding: '2px 8px', borderRadius: '4px', fontSize: '11px',
                border: `1px solid ${C.border}`, background: C.bgApp,
              }}>
                📎 {att.name}
                <button onClick={() => setAttachments(p => p.filter((_, j) => j !== i))}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.textTertiary, fontSize: '13px', padding: '0 2px' }}>×</button>
              </span>
            ))}
          </div>
        </div>
        {/* Move to Processed checkbox */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <input type="checkbox" id="moveToProcessed" checked={moveToProcessed}
            onChange={e => setMoveToProcessed(e.target.checked)}
            style={{ width: '14px', height: '14px', cursor: 'pointer' }} />
          <label htmlFor="moveToProcessed" style={{ fontSize: '12px', color: C.textSecondary, cursor: 'pointer' }}>
            Move to Processed after forwarding
          </label>
        </div>
        <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
          <button style={S.btnSecondary(false)} onClick={onClose}>Cancel</button>
          <button style={S.btnPrimary(btnHov)} onClick={handleSend}
            onMouseEnter={() => setBtnHov(true)} onMouseLeave={() => setBtnHov(false)}>
            <IconForward /> Forward
          </button>
        </div>
      </div>
    </div>
  );
};

// =============================
// SIDEBAR
// =============================

const EmailItem = ({ email, selected, onClick, onContextMenu, assignedColor }) => {
  const [hov, setHov] = useState(false);
  const hexToRgba = (hex, alpha) => {
    if (!hex || !hex.startsWith('#')) return null;
    const raw = hex.slice(1);
    const normalized = raw.length === 3 ? raw.split('').map(c => c + c).join('') : raw;
    const intVal = Number.parseInt(normalized, 16);
    if (Number.isNaN(intVal)) return null;
    const r = (intVal >> 16) & 255;
    const g = (intVal >> 8) & 255;
    const b = intVal & 255;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };
  const assignedTint = assignedColor
    ? hexToRgba(assignedColor, selected ? 0.24 : hov ? 0.16 : 0.1)
    : null;

  return (
    <div style={{
      ...S.emailItem(selected, hov),
      borderLeft: assignedColor ? `3px solid ${assignedColor}` : '3px solid transparent',
      backgroundColor: assignedTint || (selected ? C.brandLight : hov ? '#F9FAFB' : 'white'),
    }}
      onClick={() => onClick(email)}
      onContextMenu={(e) => { e.preventDefault(); onContextMenu && onContextMenu(e, email); }}
      onMouseEnter={() => setHov(true)} onMouseLeave={() => setHov(false)}>
      <div style={S.emailItemRow}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
          {email.unread && <div style={S.unreadDot} />}
          <span style={S.emailSender(email.unread)}>{email.sender}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          {email.assignedTo && <span style={{ fontSize: '10px', color: assignedColor || C.textTertiary, fontWeight: 500 }}>{email.assignedTo}</span>}
          <span style={S.emailTime}>{email.time}</span>
        </div>
      </div>
      <div style={S.emailSubject(email.unread)}>{email.subject}</div>
      <div style={S.emailPreview}>{email.preview}</div>
    </div>
  );
};

const Sidebar = ({ emails, selectedId, onSelect, onCompose, onOpenFolder, onFileDrop, searchQuery, setSearchQuery, activeTab, setActiveTab, onContextMenu, users, currentUser, graphConnected, graphSyncing, onSyncMailbox }) => {
  const [dropActive, setDropActive] = useState(false);
  const q = searchQuery.toLowerCase();
  const inboxEmails = emails.filter(e => !e.processed && !e.flagged && (e.subject.toLowerCase().includes(q) || e.sender.toLowerCase().includes(q)));
  const myEmails = emails.filter(e => !e.processed && !e.flagged && e.assignedTo === currentUser && (e.subject.toLowerCase().includes(q) || e.sender.toLowerCase().includes(q)));
  const processedEmails = emails.filter(e => e.processed && !e.flagged && (e.subject.toLowerCase().includes(q) || e.sender.toLowerCase().includes(q)));
  const flaggedEmails = emails.filter(e => e.flagged && (e.subject.toLowerCase().includes(q) || e.sender.toLowerCase().includes(q)));
  const displayed = activeTab === 'Processed'
    ? processedEmails
    : activeTab === 'My Emails'
      ? myEmails
      : activeTab === 'Flagged'
        ? flaggedEmails
        : inboxEmails;
  const unreadCount = inboxEmails.filter(e => e.unread).length;
  const myCount = myEmails.length;
  const processedCount = processedEmails.length;
  const flaggedCount = flaggedEmails.length;
  const tabs = [
    { key: 'Inbox', count: unreadCount },
    { key: 'My Emails', count: myCount },
    { key: 'Processed', count: processedCount },
    { key: 'Flagged', count: flaggedCount },
  ];
  const getUserColor = (name) => { const u = users.find(u => u.name === name); return u ? u.color : null; };

  const handleDragOver = (e) => { e.preventDefault(); setDropActive(true); };
  const handleDragLeave = () => setDropActive(false);
  const handleDrop = (e) => { setDropActive(false); onFileDrop(e); };

  return (
    <aside style={S.sidebar}>
      <div style={S.sidebarHeader}>
        <div style={S.sidebarActions}>
          <input style={S.searchInput} type="text" placeholder="Search emails…"
            value={searchQuery} onChange={e => setSearchQuery(e.target.value)} />
          <button style={S.folderBtn} onClick={onOpenFolder} title="Import from folder">
            <IconFolder />
          </button>
          {graphConnected && (
            <button
              style={{ ...S.folderBtn, color: graphSyncing ? C.textTertiary : C.brand }}
              onClick={onSyncMailbox}
              disabled={graphSyncing}
              title={graphSyncing ? 'Syncing...' : 'Sync shared mailbox'}
            >
              {graphSyncing ? '↻' : '↓'}
            </button>
          )}
          <button style={{ ...S.composeBtn, padding: '7px 13px', fontSize: '16px' }} onClick={onCompose} title="Compose">+</button>
        </div>
        <div style={S.filterTabs}>
          {tabs.map(tab => (
            <div key={tab.key} style={S.filterTab(activeTab === tab.key)} onClick={() => setActiveTab(tab.key)}>
              <span>{tab.key}</span>
              <span style={{
                minWidth: '18px',
                height: '18px',
                borderRadius: '999px',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: '10px',
                fontWeight: 700,
                background: activeTab === tab.key ? C.brand : C.bgApp,
                color: activeTab === tab.key ? C.white : C.textSecondary,
                padding: '0 5px',
              }}>{tab.count}</span>
            </div>
          ))}
        </div>
      </div>
      <div style={S.scrollArea}>
        {displayed.length === 0 && (
          <div style={{ padding: '24px', color: C.textTertiary, fontSize: '13px', textAlign: 'center' }}>
            {activeTab === 'Processed'
              ? 'No processed emails yet.'
              : activeTab === 'Flagged'
                ? 'No flagged emails.'
                : 'No emails match your search.'}
          </div>
        )}
        {displayed.map(email => (
          <EmailItem key={email.id} email={email} selected={selectedId === email.id} onClick={onSelect}
            onContextMenu={onContextMenu} assignedColor={getUserColor(email.assignedTo)} />
        ))}
      </div>

      {/* Outlook drag-and-drop zone */}
      <div
        style={S.dropZone(dropActive)}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {dropActive ? 'Release to import email' : 'Drop .msg / .eml here'}
      </div>
    </aside>
  );
};

// =============================
// CENTER PANEL
// =============================

const CenterPanel = ({ email, onGenerate, processing, onFlag, onManualResponse, onForward, manualMode, width, emailId, agentActivity, selectedModel, setSelectedModel, availableModels }) => {
  const [genHov, setGenHov]   = useState(false);
  const [flagHov, setFlagHov] = useState(false);
  const [manualHov, setManualHov] = useState(false);
  const [fwdHov, setFwdHov] = useState(false);
  const [showActivity, setShowActivity] = useState(false);
  const isProcessed = email?.processed === true;

  if (!email) {
    return (
      <section style={{ ...S.centerPanel, width }}>
        <div style={S.emptyState}>
          <IconStar size={32} />
          <div style={{ fontSize: '14px', fontWeight: 500 }}>Select an email to view it</div>
          <div style={{ fontSize: '12px' }}>Choose from the inbox on the left</div>
        </div>
      </section>
    );
  }

  return (
    <section style={{ ...S.centerPanel, width }}>
      <div style={S.emailDetailHeader}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <div style={S.detailSubject}>{email.subject}</div>
          {(email.replies || []).length > 0 && (
            <span style={{ fontSize: '11px', color: C.textSecondary, fontWeight: 500, whiteSpace: 'nowrap' }}>
              {(email.replies || []).length} {(email.replies || []).length === 1 ? 'reply' : 'replies'}
            </span>
          )}
        </div>
      </div>

      {/* Thread view: original message + any sent replies */}
      <div style={S.threadContainer}>
        {/* Original incoming email */}
        <div style={S.threadMessage(false)}>
          <div style={S.threadMeta}>
            <div style={S.threadAvatar(false)}>{email.avatarText}</div>
            <div>
              <div style={S.threadSender}>{email.sender} &lt;{email.email}&gt;</div>
              <div style={{ fontSize: '11px', color: C.textSecondary }}>To: ASM Customer Service</div>
            </div>
            <span style={S.threadTime}>{email.time}</span>
          </div>
          <div style={S.threadBody}
            dangerouslySetInnerHTML={{ __html: email.htmlBody || plaintextToHtml(email.body) }}
          />
          {/* File attachments (non-inline) */}
          {(email.attachments || []).length > 0 && (
            <div style={{ marginTop: '10px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
              {(email.attachments || []).map((att, i) => (
                <a key={i}
                  href={`data:${att.mime};base64,${att.data}`}
                  download={att.name}
                  style={{
                    display: 'inline-flex', alignItems: 'center', gap: '5px',
                    padding: '4px 10px', borderRadius: '5px', fontSize: '12px',
                    border: `1px solid ${C.border}`, background: C.bgApp,
                    color: C.brand, textDecoration: 'none',
                  }}>
                  📎 {att.name}
                </a>
              ))}
            </div>
          )}
        </div>

        {/* Sent replies & forwards */}
        {(email.replies || []).map((reply, i) => {
          // Determine if this reply is from staff (Eurofins) or customer
          const isStaffReply = reply.sender?.toLowerCase().includes('eurofins') ||
                               reply.sender?.toLowerCase().includes('support') ||
                               reply.sender?.toLowerCase().includes('customer service');
          const avatarText = reply.isForward ? 'FW' : (isStaffReply ? 'CS' : reply.sender?.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase() || 'CU');

          return (
          <div key={i} style={{
            ...S.threadMessage(isStaffReply),
            backgroundColor: reply.isForward ? '#FEF3C7' : (isStaffReply ? C.brandLight : '#f8f9fa'),
          }}>
            <div style={S.threadMeta}>
              <div style={S.threadAvatar(isStaffReply)}>{avatarText}</div>
              <div>
                <div style={S.threadSender}>
                  {reply.isForward ? 'Forwarded' : (reply.sender || 'Unknown')}
                </div>
                <div style={{ fontSize: '11px', color: C.textSecondary }}>
                  {reply.isForward ? `To: ${reply.to || ''}` : (isStaffReply ? `To: ${reply.to || email.sender}` : 'To: Eurofins Support')}
                  {reply.cc ? ` · CC: ${reply.cc}` : ''}
                </div>
              </div>
              <span style={S.threadTime}>{reply.time}</span>
            </div>
            <div style={S.threadBody} dangerouslySetInnerHTML={{ __html: reply.html }} />
            {/* Reply attachments */}
            {(reply.attachments || []).length > 0 && (
              <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                {reply.attachments.map((att, j) => (
                  <a key={j}
                    href={`data:${att.mime};base64,${att.data}`}
                    download={att.name}
                    style={{
                      display: 'inline-flex', alignItems: 'center', gap: '5px',
                      padding: '4px 10px', borderRadius: '5px', fontSize: '12px',
                      border: `1px solid ${C.border}`, background: C.bgApp,
                      color: C.brand, textDecoration: 'none',
                    }}>
                    📎 {att.name}
                  </a>
                ))}
              </div>
            )}
          </div>
        );
        })}


      </div>

      <div style={{
        padding: '4px 24px 0',
        display: 'flex',
        justifyContent: 'flex-end',
        alignItems: 'center',
        flexShrink: 0,
      }}>
        <button
          onClick={() => setShowActivity(v => !v)}
          style={{
            border: `1px solid #D5DEEC`,
            background: C.white,
            color: showActivity ? C.brand : C.textSecondary,
            borderRadius: '999px',
            padding: '4px 10px',
            fontSize: '10px',
            fontWeight: 600,
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
          }}
          title={showActivity ? 'Hide agent activity' : 'Show agent activity'}
        >
          <span>{showActivity ? '▼' : '▲'}</span>
          <span>Agent Activity</span>
        </button>
      </div>

      {showActivity && <AgentActivityPanel activity={agentActivity || []} processing={processing} />}

      <div style={S.detailActions}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button disabled={processing || isProcessed || manualMode}
            style={{ ...S.btnPrimary(genHov), opacity: (processing || isProcessed || manualMode) ? 0.5 : 1, cursor: (processing || isProcessed || manualMode) ? 'not-allowed' : 'pointer' }}
            onMouseEnter={() => setGenHov(true)} onMouseLeave={() => setGenHov(false)}
            onClick={() => onGenerate(email)}
            title={isProcessed ? 'Already replied to this email' : ''}>
            {processing ? 'Generating…' : '✦ Generate Draft'}
          </button>
          <select
            value={selectedModel}
            onChange={e => setSelectedModel(e.target.value)}
            disabled={processing || availableModels.length === 0}
            style={{
              padding: '7px 8px', fontSize: '12px', borderRadius: '6px',
              border: `1px solid ${C.border}`, background: C.white,
              color: C.textPrimary, cursor: processing ? 'not-allowed' : 'pointer',
              fontFamily: 'inherit', outline: 'none',
              opacity: processing ? 0.5 : 1,
              minWidth: '140px',
            }}>
            {availableModels.length === 0
              ? <option value="">Loading models…</option>
              : availableModels.map(m => (
                  <option key={m.value} value={m.value}>{m.label}</option>
                ))
            }
          </select>
        </div>
        <button disabled={processing || manualMode}
          style={{
            ...S.btnSecondary(manualHov),
            opacity: (processing || manualMode) ? 0.5 : 1,
            cursor: (processing || manualMode) ? 'not-allowed' : 'pointer',
          }}
          onMouseEnter={() => setManualHov(true)} onMouseLeave={() => setManualHov(false)}
          onClick={onManualResponse}
          title="Write a manual response without AI">
          ✎ Manual Response
        </button>
        <button
          style={{
            ...S.btnSecondary(fwdHov),
            fontSize: '12px', padding: '7px 12px',
          }}
          onMouseEnter={() => setFwdHov(true)} onMouseLeave={() => setFwdHov(false)}
          onClick={onForward}
          title="Forward this email to someone else">
          <IconForward /> Forward
        </button>
        <button style={S.btnWarning(flagHov)}
          onMouseEnter={() => setFlagHov(true)} onMouseLeave={() => setFlagHov(false)}
          onClick={onFlag}>
          <IconFlag /> Flag
        </button>
      </div>

    </section>
  );
};

// =============================
// RICH TEXT EDITOR TOOLBAR
// =============================

const RichToolbar = ({ editorRef, onAttach, quickAttachments }) => {
  const [showFontColor, setShowFontColor] = useState(false);
  const [showHighlight, setShowHighlight] = useState(false);
  const [showFontFamily, setShowFontFamily] = useState(false);
  const [showSymbols, setShowSymbols] = useState(false);
  const [showQuickAttach, setShowQuickAttach] = useState(false);

  const exec = (cmd, val) => {
    editorRef.current && editorRef.current.focus();
    document.execCommand(cmd, false, val || null);
  };

  const FONT_FAMILIES = ['Arial', 'Calibri', 'Courier New', 'Georgia', 'Helvetica', 'Times New Roman', 'Verdana'];
  const PALETTE = ['#000000','#333333','#666666','#003883','#3B82F6','#10B981','#F59E0B','#EF4444','#8B5CF6','#EC4899'];
  const HIGHLIGHT_COLORS = ['#FFFF00','#00FF00','#00FFFF','#FF69B4','#FFA500','#E6E6FA','transparent'];
  const SYMBOLS = ['©','®','™','€','£','¥','°','±','÷','×','µ','¶','§','†','‡','•','…','—','–','←','→','↑','↓','★','♦','♣','♠','♥'];

  const insertTable = () => {
    editorRef.current && editorRef.current.focus();
    const html = '<table style="border-collapse:collapse;width:100%;margin:8px 0"><tbody>' +
      [0,1,2].map(() => '<tr>' + [0,1,2].map(() => '<td style="border:1px solid #ccc;padding:6px;min-width:60px">&nbsp;</td>').join('') + '</tr>').join('') +
      '</tbody></table><p></p>';
    document.execCommand('insertHTML', false, html);
  };

  const dropdownStyle = {
    position: 'absolute', top: '100%', left: 0, zIndex: 100,
    background: 'white', border: `1px solid ${C.border}`, borderRadius: '6px',
    boxShadow: '0 4px 12px rgba(0,0,0,0.12)', padding: '6px', minWidth: '120px',
  };

  const tools = [
    { label: 'B',  title: 'Bold',          cmd: 'bold',            style: { fontWeight: 'bold' } },
    { label: 'I',  title: 'Italic',        cmd: 'italic',          style: { fontStyle: 'italic' } },
    { label: 'U',  title: 'Underline',     cmd: 'underline',       style: { textDecoration: 'underline' } },
    { label: '—',  title: 'Strikethrough', cmd: 'strikeThrough',   style: {} },
    { sep: true },
    { label: '≡',  title: 'Bullet list',   cmd: 'insertUnorderedList', style: {} },
    { label: '1.',  title: 'Numbered list', cmd: 'insertOrderedList',   style: {} },
    { sep: true },
    { label: '→',  title: 'Indent',        cmd: 'indent',          style: {} },
    { label: '←',  title: 'Outdent',       cmd: 'outdent',         style: {} },
    { sep: true },
    { label: '↺',  title: 'Undo',          cmd: 'undo',            style: {} },
    { label: '↻',  title: 'Redo',          cmd: 'redo',            style: {} },
  ];

  return (
    <div className="rich-toolbar">
      {/* Font family dropdown */}
      <div style={{ position: 'relative' }}>
        <button title="Font family" className="rich-toolbar-btn" style={{ fontSize: '10px', minWidth: '50px' }}
          onMouseDown={e => { e.preventDefault(); setShowFontFamily(!showFontFamily); setShowFontColor(false); setShowHighlight(false); setShowSymbols(false); setShowQuickAttach(false); }}>
          Font ▾
        </button>
        {showFontFamily && (
          <div style={dropdownStyle}>
            {FONT_FAMILIES.map(ff => (
              <div key={ff} style={{ padding: '4px 8px', cursor: 'pointer', fontSize: '12px', fontFamily: ff }}
                onMouseDown={e => { e.preventDefault(); exec('fontName', ff); setShowFontFamily(false); }}
                onMouseEnter={e => e.currentTarget.style.background = C.bgApp}
                onMouseLeave={e => e.currentTarget.style.background = 'white'}>
                {ff}
              </div>
            ))}
          </div>
        )}
      </div>
      <span style={{ width: '1px', background: C.border, margin: '2px 4px', alignSelf: 'stretch' }} />

      {tools.map((t, i) =>
        t.sep
          ? <span key={i} style={{ width: '1px', background: C.border, margin: '2px 4px', alignSelf: 'stretch' }} />
          : <button key={i} title={t.title} className="rich-toolbar-btn" style={t.style}
              onMouseDown={e => { e.preventDefault(); exec(t.cmd); }}>
              {t.label}
            </button>
      )}

      {/* Font color */}
      <span style={{ width: '1px', background: C.border, margin: '2px 4px', alignSelf: 'stretch' }} />
      <div style={{ position: 'relative' }}>
        <button title="Font color" className="rich-toolbar-btn" style={{ fontSize: '11px' }}
          onMouseDown={e => { e.preventDefault(); setShowFontColor(!showFontColor); setShowHighlight(false); setShowFontFamily(false); setShowSymbols(false); setShowQuickAttach(false); }}>
          A<span style={{ display: 'block', height: '2px', background: '#EF4444', marginTop: '1px' }} />
        </button>
        {showFontColor && (
          <div style={{ ...dropdownStyle, display: 'flex', flexWrap: 'wrap', gap: '3px', width: '130px', minWidth: '130px' }}>
            {PALETTE.map(c => (
              <div key={c} style={{ width: '18px', height: '18px', background: c, borderRadius: '3px', cursor: 'pointer', border: '1px solid #ccc' }}
                onMouseDown={e => { e.preventDefault(); exec('foreColor', c); setShowFontColor(false); }} />
            ))}
          </div>
        )}
      </div>

      {/* Highlight color */}
      <div style={{ position: 'relative' }}>
        <button title="Highlight" className="rich-toolbar-btn" style={{ fontSize: '11px', background: '#FFFF00', borderRadius: '3px', padding: '2px 5px' }}
          onMouseDown={e => { e.preventDefault(); setShowHighlight(!showHighlight); setShowFontColor(false); setShowFontFamily(false); setShowSymbols(false); setShowQuickAttach(false); }}>
          H
        </button>
        {showHighlight && (
          <div style={{ ...dropdownStyle, display: 'flex', flexWrap: 'wrap', gap: '3px', width: '130px', minWidth: '130px' }}>
            {HIGHLIGHT_COLORS.map(c => (
              <div key={c} style={{ width: '18px', height: '18px', background: c === 'transparent' ? 'white' : c, borderRadius: '3px', cursor: 'pointer', border: '1px solid #ccc', position: 'relative' }}
                onMouseDown={e => { e.preventDefault(); exec('hiliteColor', c); setShowHighlight(false); }}>
                {c === 'transparent' && <span style={{ position: 'absolute', top: '1px', left: '3px', fontSize: '10px', color: '#999' }}>✕</span>}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Table insertion */}
      <span style={{ width: '1px', background: C.border, margin: '2px 4px', alignSelf: 'stretch' }} />
      <button title="Insert 3×3 table" className="rich-toolbar-btn" style={{ fontSize: '10px' }}
        onMouseDown={e => { e.preventDefault(); insertTable(); }}>
        ⊞
      </button>

      {/* Symbol picker */}
      <div style={{ position: 'relative' }}>
        <button title="Insert symbol" className="rich-toolbar-btn" style={{ fontSize: '11px' }}
          onMouseDown={e => { e.preventDefault(); setShowSymbols(!showSymbols); setShowFontColor(false); setShowHighlight(false); setShowFontFamily(false); setShowQuickAttach(false); }}>
          Ω
        </button>
        {showSymbols && (
          <div style={{ ...dropdownStyle, display: 'flex', flexWrap: 'wrap', gap: '2px', width: '180px', minWidth: '180px' }}>
            {SYMBOLS.map(s => (
              <button key={s} style={{ width: '26px', height: '26px', border: '1px solid #eee', background: 'white', cursor: 'pointer', fontSize: '14px', borderRadius: '3px', fontFamily: 'inherit' }}
                onMouseDown={e => { e.preventDefault(); exec('insertText', s); setShowSymbols(false); }}>
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Quick Attachments */}
      {quickAttachments && quickAttachments.length > 0 && (
        <>
          <span style={{ width: '1px', background: C.border, margin: '2px 4px', alignSelf: 'stretch' }} />
          <div style={{ position: 'relative' }}>
            <button title="Quick Attach" className="rich-toolbar-btn" style={{ fontSize: '10px' }}
              onMouseDown={e => { e.preventDefault(); setShowQuickAttach(!showQuickAttach); setShowFontColor(false); setShowHighlight(false); setShowFontFamily(false); setShowSymbols(false); }}>
              📎+
            </button>
            {showQuickAttach && (
              <div style={dropdownStyle}>
                {quickAttachments.map(f => (
                  <div key={f} style={{ padding: '4px 8px', cursor: 'pointer', fontSize: '11px', color: C.textPrimary }}
                    onMouseDown={async (e) => {
                      e.preventDefault();
                      setShowQuickAttach(false);
                      try {
                        const res = await fetch(`/api/quick-attachments/${encodeURIComponent(f)}`);
                        const blob = await res.blob();
                        const file = new File([blob], f, { type: blob.type });
                        if (onAttach) onAttach(file);
                      } catch (err) { console.error('Quick attach error:', err); }
                    }}
                    onMouseEnter={e => e.currentTarget.style.background = C.bgApp}
                    onMouseLeave={e => e.currentTarget.style.background = 'white'}>
                    📎 {f}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}

      {onAttach && (
        <>
          <span style={{ width: '1px', background: C.border, margin: '2px 4px', alignSelf: 'stretch' }} />
          <button title="Add attachment" className="rich-toolbar-btn"
            onMouseDown={e => { e.preventDefault(); onAttach(); }}>
            <IconPaperclip />
          </button>
        </>
      )}
    </div>
  );
};

// =============================
// WRITING AGENT (chat bar inside editor)
// =============================

const QUICK_CHIPS = [
  'Make more concise',
  'More formal',
  'Less formal',
  'Fix grammar',
  'Translate to Dutch',
];

const WritingAgent = ({ editorRef }) => {
  const [instruction, setInstruction] = useState('');
  const [rewriting, setRewriting]     = useState(false);

  const handleRewrite = async (text) => {
    const instr = (text || instruction).trim();
    if (!instr) return;
    setInstruction('');
    setRewriting(true);
    try {
      const currentHtml = editorRef.current?.innerHTML || '';
      const res = await fetch('/api/rewrite-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ html: currentHtml, instruction: instr }),
      });
      const data = await res.json();
      if (data.result && editorRef.current) {
        editorRef.current.innerHTML = data.result;
      }
    } catch (err) {
      console.error('Rewrite error:', err);
    } finally {
      setRewriting(false);
    }
  };

  const handleChip = (chip) => handleRewrite(chip);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleRewrite(instruction);
    }
  };

  return (
    <div style={{
      borderTop: `1px solid ${C.border}`,
      padding: '7px 10px',
      background: '#F9FAFB',
      display: 'flex',
      flexDirection: 'column',
      gap: '5px',
      flexShrink: 0,
    }}>
      {/* Quick chips */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
        {QUICK_CHIPS.map(chip => (
          <button key={chip}
            disabled={rewriting}
            style={{
              ...S.btnSmall(false),
              fontSize: '10px',
              padding: '4px 8px',
              width: 'auto',
              textAlign: 'center',
              borderRadius: '14px',
              border: `1px solid ${C.border}`,
              background: C.white,
              color: C.textPrimary,
              opacity: rewriting ? 0.5 : 1,
              cursor: rewriting ? 'not-allowed' : 'pointer',
            }}
            onClick={() => handleChip(chip)}>
            {chip}
          </button>
        ))}
      </div>
      {/* Free-text input + send */}
      <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
        <input
          style={{
            ...S.input,
            flex: 1,
            padding: '8px 10px',
            fontSize: '11px',
            backgroundColor: 'white',
            minHeight: '42px',
            borderRadius: '8px',
          }}
          placeholder="Custom instruction…"
          value={instruction}
          onChange={e => setInstruction(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={rewriting}
        />
        <button
          style={{
            ...S.btnPrimary(false),
            padding: '8px 10px',
            minHeight: '42px',
            opacity: rewriting ? 0.65 : 1,
            cursor: rewriting ? 'not-allowed' : 'pointer',
            flexShrink: 0,
            borderRadius: '8px',
          }}
          disabled={rewriting}
          onClick={() => handleRewrite(instruction)}>
          {rewriting ? <span className="spinner" /> : <IconArrow />}
        </button>
      </div>
    </div>
  );
};



// =============================
// REASONING INFO (i) POPOVER
// =============================

const DB_LABELS = {
  search_testportfolio:    'test portfolio',
  search_sample_logistic:  'sample logistics',
  search_turnaround_times: 'turnaround times',
  search_containers:       'container catalogue',
  get_database_schema:     'database schema',
};

const ReasoningInfo = ({ tools, summary }) => {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const toolNames = [...new Set((tools || []).map(t => t.name).filter(n => n && n !== 'get_database_schema'))];
  const labels = toolNames.map(n => DB_LABELS[n] || n);
  const queryCount = (tools || []).length;

  if (queryCount === 0 && !summary) return null;

  return (
    <div ref={ref} style={{ position: 'relative', display: 'inline-flex' }}>
      <button
        onClick={() => setOpen(o => !o)}
        title="View agent reasoning"
        style={{
          background: open ? C.brandLight : 'none',
          border: `1px solid ${open ? C.brand : C.border}`,
          borderRadius: '50%',
          width: '22px', height: '22px', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          color: open ? C.brand : C.textSecondary,
          transition: 'all 0.15s',
          padding: 0,
          flexShrink: 0,
        }}
      >
        <IconInfo />
      </button>
      {open && (
        <div style={{
          position: 'absolute', top: '28px', right: '0', zIndex: 100,
          background: 'white', border: `1px solid ${C.border}`,
          borderRadius: '8px', padding: '12px 14px', minWidth: '220px', maxWidth: '320px',
          boxShadow: '0 4px 16px rgba(0,0,0,0.12)',
          fontSize: '12px', color: C.textSecondary, lineHeight: 1.5,
        }}>
          <div style={{ fontWeight: 700, color: C.textPrimary, marginBottom: '6px', fontSize: '12px' }}>
            Agent Reasoning
          </div>
          <div style={{ marginBottom: '4px' }}>
            <strong>{queryCount}</strong> database {queryCount === 1 ? 'query' : 'queries'} performed
          </div>
          {labels.length > 0 && (
            <div style={{ marginBottom: '6px' }}>
              Consulted: <em>{labels.join(', ')}</em>
            </div>
          )}
          {summary && (
            <div style={{
              borderTop: `1px solid ${C.border}`, paddingTop: '8px', marginTop: '4px',
              fontSize: '11px', lineHeight: 1.45,
            }}>
              {summary}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

// =============================
// AGENT ACTIVITY PANEL
// =============================

const AgentActivityPanel = ({ activity, processing }) => {
  const [expandedAgents, setExpandedAgents] = useState({});
  const [expandedTools, setExpandedTools] = useState({});

  if (!processing && activity.length === 0) return null;

  const toggleAgent = (agentId) => {
    setExpandedAgents(prev => ({ ...prev, [agentId]: !prev[agentId] }));
  };

  const toggleTool = (toolKey) => {
    setExpandedTools(prev => ({ ...prev, [toolKey]: !prev[toolKey] }));
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'running': return '⏳';
      case 'complete': return '✅';
      case 'skipped': return '⏭️';
      default: return '⚪';
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'running': return C.warning;
      case 'complete': return '#16A34A';
      case 'skipped': return C.textTertiary;
      default: return C.textSecondary;
    }
  };

  return (
    <div style={{
      margin: '12px 24px',
      border: `1px solid ${C.border}`,
      borderRadius: '8px',
      background: '#FAFAFA',
      fontSize: '12px',
    }}>
      <div style={{
        padding: '10px 14px',
        borderBottom: `1px solid ${C.border}`,
        background: C.brandLight,
        borderRadius: '8px 8px 0 0',
        fontWeight: 600,
        color: C.brand,
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
      }}>
        <span>🤖</span>
        <span>Agent Activity</span>
        {processing && (
          <span style={{
            marginLeft: 'auto',
            fontSize: '10px',
            color: C.warning,
            fontWeight: 500,
          }}>
            Processing...
          </span>
        )}
      </div>

      <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
        {activity.length === 0 && processing && (
          <div style={{ padding: '16px', textAlign: 'center', color: C.textTertiary }}>
            Initializing agents...
          </div>
        )}

        {activity.map((entry) => (
          <div key={entry.id} style={{ borderBottom: `1px solid ${C.border}` }}>
            {/* Handoff Entry - shows data passed between agents */}
            {entry.type === 'handoff' ? (
              <div>
                <div
                  onClick={() => toggleAgent(entry.id)}
                  style={{
                    padding: '10px 14px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    background: '#FEF3C7',
                    transition: 'background 0.15s',
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = '#FDE68A'}
                  onMouseLeave={(e) => e.currentTarget.style.background = '#FEF3C7'}
                >
                  <span style={{ fontSize: '10px', color: C.textTertiary }}>
                    {expandedAgents[entry.id] ? '▼' : '▶'}
                  </span>
                  <span>🔄</span>
                  <span style={{ fontWeight: 600, color: C.textPrimary }}>
                    {entry.fromAgent} → {entry.toAgent}
                  </span>
                  <span style={{
                    fontSize: '10px',
                    color: C.warning,
                    fontWeight: 500,
                  }}>
                    HANDOFF
                  </span>
                </div>
                {expandedAgents[entry.id] && (
                  <div style={{ background: '#FFFBEB', padding: '10px 14px 10px 30px' }}>
                    {/* Technical Answer */}
                    <div style={{ marginBottom: '10px' }}>
                      <div style={{
                        fontWeight: 600,
                        fontSize: '11px',
                        color: C.textSecondary,
                        marginBottom: '4px',
                      }}>
                        📋 Technical Answer from LabDataAgent:
                      </div>
                      <pre style={{
                        margin: 0,
                        padding: '8px',
                        background: 'white',
                        border: `1px solid ${C.border}`,
                        borderRadius: '4px',
                        fontSize: '10px',
                        whiteSpace: 'pre-wrap',
                        wordBreak: 'break-word',
                        maxHeight: '150px',
                        overflowY: 'auto',
                        color: C.textPrimary,
                      }}>
                        {entry.data?.technical_answer || '(no data)'}
                      </pre>
                    </div>
                    {/* Original Email */}
                    {entry.data?.original_email && (
                      <div style={{ marginBottom: '10px' }}>
                        <div style={{
                          fontWeight: 600,
                          fontSize: '11px',
                          color: C.textSecondary,
                          marginBottom: '4px',
                        }}>
                          ✉️ Original Customer Email:
                        </div>
                        <pre style={{
                          margin: 0,
                          padding: '8px',
                          background: 'white',
                          border: `1px solid ${C.border}`,
                          borderRadius: '4px',
                          fontSize: '10px',
                          whiteSpace: 'pre-wrap',
                          wordBreak: 'break-word',
                          maxHeight: '100px',
                          overflowY: 'auto',
                          color: C.textPrimary,
                        }}>
                          {entry.data.original_email}
                        </pre>
                      </div>
                    )}
                    {/* Conversation History */}
                    <div>
                      <div style={{
                        fontWeight: 600,
                        fontSize: '11px',
                        color: C.textSecondary,
                        marginBottom: '4px',
                      }}>
                        💬 Previous Replies{entry.data?.conversation_history?.length > 0
                          ? ` (${entry.data.conversation_history.length}):`
                          : ':'}
                      </div>
                      {entry.data?.conversation_history?.length > 0 ? (
                        <div style={{
                          background: 'white',
                          border: `1px solid ${C.border}`,
                          borderRadius: '4px',
                          maxHeight: '120px',
                          overflowY: 'auto',
                        }}>
                          {entry.data.conversation_history.map((reply, idx) => (
                            <div key={idx} style={{
                              padding: '6px 8px',
                              borderBottom: idx < entry.data.conversation_history.length - 1 ? `1px solid ${C.border}` : 'none',
                              fontSize: '10px',
                            }}>
                              <div style={{ fontWeight: 500, color: C.brand }}>
                                {reply.sender || 'Unknown'} - {reply.time || ''}
                              </div>
                              <div style={{ color: C.textSecondary, marginTop: '2px' }}>
                                {(reply.body || reply.content || '').substring(0, 100)}
                                {(reply.body || reply.content || '').length > 100 ? '...' : ''}
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div style={{
                          fontSize: '10px',
                          color: C.textSecondary,
                          fontStyle: 'italic',
                          padding: '6px 8px',
                          background: 'white',
                          border: `1px solid ${C.border}`,
                          borderRadius: '4px',
                        }}>
                          No previous replies (new conversation)
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
            /* Agent Entry */
            <div>
            <div
              onClick={() => toggleAgent(entry.id)}
              style={{
                padding: '10px 14px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                background: 'white',
                transition: 'background 0.15s',
              }}
              onMouseEnter={(e) => e.currentTarget.style.background = '#F9FAFB'}
              onMouseLeave={(e) => e.currentTarget.style.background = 'white'}
            >
              <span style={{ fontSize: '10px', color: C.textTertiary }}>
                {expandedAgents[entry.id] ? '▼' : '▶'}
              </span>
              <span>{getStatusIcon(entry.status)}</span>
              <span style={{ fontWeight: 600, color: C.textPrimary }}>{entry.name}</span>
              <span style={{
                fontSize: '10px',
                color: getStatusColor(entry.status),
                fontWeight: 500,
                textTransform: 'uppercase',
              }}>
                {entry.status}
              </span>
              {entry.tools && entry.tools.length > 0 && (
                <span style={{
                  marginLeft: 'auto',
                  fontSize: '10px',
                  color: C.textTertiary,
                  background: C.bgApp,
                  padding: '2px 6px',
                  borderRadius: '4px',
                }}>
                  {entry.tools.length} tool{entry.tools.length !== 1 ? 's' : ''}
                </span>
              )}
              {entry.reason && (
                <span style={{
                  marginLeft: 'auto',
                  fontSize: '10px',
                  color: C.textTertiary,
                  fontStyle: 'italic',
                }}>
                  ({entry.reason})
                </span>
              )}
            </div>

            {/* Expanded Tool List */}
            {expandedAgents[entry.id] && entry.tools && entry.tools.length > 0 && (
              <div style={{ background: '#F9FAFB', padding: '0 14px 10px 30px' }}>
                {entry.tools.map((tool, idx) => {
                  const toolKey = `${entry.id}-${idx}`;
                  const isExpanded = expandedTools[toolKey];
                  return (
                    <div key={toolKey} style={{ marginTop: '6px' }}>
                      <div
                        onClick={() => toggleTool(toolKey)}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          cursor: 'pointer',
                          padding: '6px 10px',
                          background: 'white',
                          borderRadius: '6px',
                          border: `1px solid ${C.border}`,
                        }}
                      >
                        <span style={{ fontSize: '9px', color: C.textTertiary }}>
                          {isExpanded ? '▼' : '▶'}
                        </span>
                        <span style={{ fontSize: '11px' }}>
                          {tool.status === 'running' ? '🔄' : '✔️'}
                        </span>
                        <span style={{
                          fontWeight: 500,
                          color: C.textPrimary,
                          fontFamily: 'monospace',
                          fontSize: '11px',
                        }}>
                          {tool.name}
                        </span>
                        <span style={{
                          fontSize: '10px',
                          color: tool.status === 'running' ? C.warning : '#16A34A',
                        }}>
                          {tool.status}
                        </span>
                      </div>

                      {/* Tool Details (Args/Result) */}
                      {isExpanded && (
                        <div style={{
                          marginTop: '4px',
                          marginLeft: '20px',
                          padding: '8px',
                          background: '#F3F4F6',
                          borderRadius: '4px',
                          fontSize: '10px',
                          fontFamily: 'monospace',
                        }}>
                          {tool.args && (
                            <div style={{ marginBottom: '6px' }}>
                              <div style={{ fontWeight: 600, color: C.textSecondary, marginBottom: '2px' }}>
                                Arguments:
                              </div>
                              <pre style={{
                                margin: 0,
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-all',
                                color: C.textPrimary,
                                maxHeight: '100px',
                                overflowY: 'auto',
                              }}>
                                {typeof tool.args === 'string' ? tool.args : JSON.stringify(tool.args, null, 2)}
                              </pre>
                            </div>
                          )}
                          {tool.result && (
                            <div>
                              <div style={{ fontWeight: 600, color: C.textSecondary, marginBottom: '2px' }}>
                                Result Preview:
                              </div>
                              <pre style={{
                                margin: 0,
                                whiteSpace: 'pre-wrap',
                                wordBreak: 'break-all',
                                color: C.textPrimary,
                                maxHeight: '100px',
                                overflowY: 'auto',
                              }}>
                                {typeof tool.result === 'string'
                                  ? (tool.result.length > 300 ? tool.result.substring(0, 300) + '...' : tool.result)
                                  : JSON.stringify(tool.result, null, 2).substring(0, 300)}
                              </pre>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

// =============================
// RECIPIENT FIELDS (editable To / CC)
// =============================

const RecipientFields = ({ to, setTo, cc, setCc, compact }) => {
  const [showCc, setShowCc] = useState(!!(cc && cc.length > 0));
  const pad = compact ? '6px 10px' : '8px 14px';
  const fs = compact ? '11px' : '12px';

  const fieldRow = { display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '3px' };
  const labelSt = { fontSize: fs, fontWeight: 600, color: C.textPrimary, minWidth: compact ? '24px' : '52px', flexShrink: 0 };
  const inputSt = {
    ...S.input, flex: 1, padding: '3px 6px', fontSize: fs, border: 'none',
    borderBottom: `1px solid ${C.border}`, borderRadius: 0, background: 'transparent',
  };

  return (
    <div style={{ padding: pad, borderBottom: `1px solid ${C.border}`, background: '#F9FAFB', flexShrink: 0 }}>
      <div style={fieldRow}>
        <span style={labelSt}>To:</span>
        <input style={inputSt}
          value={to} onChange={e => setTo(e.target.value)}
          placeholder="recipient@example.com" />
        {!showCc && (
          <button style={{ ...S.btnSmall(false), fontSize: '10px', padding: '2px 6px', flexShrink: 0 }}
            onClick={() => setShowCc(true)}>+CC</button>
        )}
      </div>
      {showCc && (
        <div style={fieldRow}>
          <span style={labelSt}>CC:</span>
          <input style={inputSt}
            value={cc} onChange={e => setCc(e.target.value)}
            placeholder="cc@example.com" />
        </div>
      )}
    </div>
  );
};

// =============================
// ATTACHMENT BAR (reusable)
// =============================

const AttachmentBar = ({ attachments, setAttachments, compact }) => {
  const remove = (idx) => setAttachments(prev => prev.filter((_, i) => i !== idx));

  const formatSize = (bytes) => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  if (!attachments.length) return null;

  return (
    <div style={{ padding: compact ? '4px 10px' : '6px 14px', flexShrink: 0, display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
        {attachments.map((att, i) => (
          <span key={i} style={{
            display: 'inline-flex', alignItems: 'center', gap: '4px',
            padding: '2px 8px', borderRadius: '4px', fontSize: '11px',
            border: `1px solid ${C.border}`, background: C.bgApp,
            color: C.textPrimary, maxWidth: '180px',
          }}>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              📎 {att.name}
            </span>
            <span style={{ color: C.textTertiary, flexShrink: 0 }}>({formatSize(att.size)})</span>
            <button
              onClick={() => remove(i)}
              style={{
                background: 'none', border: 'none', cursor: 'pointer',
                color: C.textTertiary, fontSize: '13px', padding: '0 2px',
                lineHeight: 1,
              }}
              title="Remove">
              ×
            </button>
          </span>
        ))}
      </div>
    </div>
  );
};

// =============================
// MANUAL COMPOSE PANEL (Outlook-style reply)
// =============================

const ManualComposePanel = ({ width, emailSender, emailSubject, onSend, onCancel, quickAttachments }) => {
  const editorRef = useRef(null);
  const fileInputRef = useRef(null);
  const [sendHov, setSendHov] = useState(false);
  const [cancelHov, setCancelHov] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [toField, setToField] = useState(emailSender || '');
  const [ccField, setCcField] = useState('');
  const [subjectField, setSubjectField] = useState(emailSubject ? `RE: ${emailSubject}` : '');

  const handleFiles = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result.split(',')[1];
        setAttachments(prev => [...prev, { name: file.name, mime: file.type || 'application/octet-stream', data: base64, size: file.size }]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  const handleSend = () => {
    const finalHtml = editorRef.current?.innerHTML || '';
    if (!finalHtml.trim() || finalHtml === '<br>') return;
    onSend(finalHtml, attachments, toField, ccField, subjectField);
  };

  return (
    <aside style={{ ...S.draftPanel, width, background: 'white' }}>
      {/* Header */}
      <div style={{
        ...S.draftPanelHeader,
        borderBottom: `1px solid ${C.border}`,
      }}>
        <div style={{ ...S.draftPanelTitle, color: C.textPrimary }}>
          <IconSend /> Manual Response
        </div>
        <button
          style={{
            ...S.btnSmall(false),
            fontSize: '11px',
            color: C.textSecondary,
            opacity: cancelHov ? 1 : 0.7,
          }}
          onMouseEnter={() => setCancelHov(true)}
          onMouseLeave={() => setCancelHov(false)}
          onClick={onCancel}
          title="Cancel manual response">
          ✕ Cancel
        </button>
      </div>

      {/* Editable To / CC + Subject */}
      <RecipientFields to={toField} setTo={setToField} cc={ccField} setCc={setCcField} />
      <div style={{ padding: '4px 14px 6px', borderBottom: `1px solid ${C.border}`, background: '#F9FAFB', flexShrink: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
        <strong style={{ fontSize: '12px', color: C.textPrimary, fontWeight: 600, flexShrink: 0 }}>Subject:</strong>
        <input
          type="text"
          value={subjectField}
          onChange={e => setSubjectField(e.target.value)}
          style={{
            flex: 1, border: 'none', outline: 'none', background: 'transparent',
            fontSize: '12px', color: C.textPrimary, fontFamily: 'inherit',
            padding: '2px 0',
          }}
        />
      </div>

      {/* Editor area */}
      <div style={{ padding: '10px 14px 0', display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
        <RichToolbar editorRef={editorRef} onAttach={(file) => {
          if (file instanceof File) {
            const reader = new FileReader();
            reader.onload = () => {
              const base64 = reader.result.split(',')[1];
              setAttachments(prev => [...prev, { name: file.name, mime: file.type || 'application/octet-stream', data: base64, size: file.size }]);
            };
            reader.readAsDataURL(file);
          } else { fileInputRef.current?.click(); }
        }} quickAttachments={quickAttachments} />
        <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }} onChange={handleFiles} />
        <div
          ref={editorRef}
          className="rich-editor"
          contentEditable
          suppressContentEditableWarning
          style={{
            flex: 1,
            minHeight: '0',
            overflowY: 'auto',
            border: `1px solid ${C.border}`,
            borderRadius: '0 0 6px 6px',
            padding: '14px 16px',
            fontSize: '13px',
            lineHeight: 1.65,
            color: C.textPrimary,
            outline: 'none',
            backgroundColor: 'white',
            fontFamily: 'inherit',
          }}
          data-placeholder="Type your response here..."
        />
        {/* Writing agent (AI rewrite assistance still available) */}
        <WritingAgent editorRef={editorRef} />
      </div>

      {/* Attachments (display only — button is in toolbar) */}
      <AttachmentBar attachments={attachments} setAttachments={setAttachments} />

      {/* Send bar */}
      <div style={{
        padding: '10px 14px',
        borderTop: `1px solid ${C.border}`,
        background: 'white',
        display: 'flex',
        gap: '8px',
        flexShrink: 0,
      }}>
        <button
          style={{ ...S.btnPrimary(sendHov), flex: 1, justifyContent: 'center', padding: '8px 16px', fontSize: '13px' }}
          onClick={handleSend}
          onMouseEnter={() => setSendHov(true)}
          onMouseLeave={() => setSendHov(false)}>
          <IconSend /> Send
        </button>
      </div>
    </aside>
  );
};

// =============================
// INFO PANEL (CRM / CLQ / Similar Questions)
// =============================

// =============================
// COLLAPSIBLE SECTION (for CLO Data)
// =============================

const CollapsibleSection = ({ title, count, children }) => {
  const [open, setOpen] = useState(true);
  return (
    <div style={{ marginBottom: '8px' }}>
      <div onClick={() => setOpen(!open)} style={{
        display: 'flex', alignItems: 'center', gap: '6px', padding: '6px 10px',
        background: C.bgApp, borderRadius: '6px', cursor: 'pointer',
        borderLeft: `3px solid ${C.brand}`,
      }}>
        <span style={{ fontSize: '10px', color: C.textTertiary, transition: 'transform 0.2s', transform: open ? 'rotate(90deg)' : 'rotate(0deg)' }}>▶</span>
        <span style={{ fontSize: '11px', fontWeight: 600, color: C.textPrimary }}>{title}</span>
        <span style={{ marginLeft: 'auto', fontSize: '10px', color: C.textTertiary, background: 'white', padding: '1px 6px', borderRadius: '4px' }}>{count}</span>
      </div>
      {open && <div style={{ paddingTop: '6px' }}>{children}</div>}
    </div>
  );
};

// =============================
// INFO PANEL (CRM, CLQ, Similar Questions, CLO, Quick Overview PDFs)
// =============================

const InfoPanel = ({ width, email, quickOverviewDocs }) => {
  const [activeTab, setActiveTab] = useState('crm');
  const [crmData, setCrmData] = useState(null);
  const [clqData, setClqData] = useState(null);
  const [similarData, setSimilarData] = useState(null);
  const [crmLoading, setCrmLoading] = useState(false);
  const [clqLoading, setClqLoading] = useState(false);
  const [similarLoading, setSimilarLoading] = useState(false);
  const [expandedSimilar, setExpandedSimilar] = useState({});

  // CLO search state
  const [cloQuery, setCloQuery] = useState('');
  const [cloResults, setCloResults] = useState(null);
  const [cloLoading, setCloLoading] = useState(false);

  // Fetch CRM + CLQ + Similar Questions when email changes
  useEffect(() => {
    if (!email) { setCrmData(null); setClqData(null); setSimilarData(null); return; }
    setCrmLoading(true);
    setClqLoading(true);
    setSimilarLoading(true);
    fetch('/api/crm-data', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender: email.sender, email: email.email }),
    }).then(r => r.json()).then(d => setCrmData(d.customer)).catch(() => {}).finally(() => setCrmLoading(false));
    fetch('/api/clq-data', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sender: email.sender, email: email.email }),
    }).then(r => r.json()).then(d => setClqData(d)).catch(() => {}).finally(() => setClqLoading(false));
    fetch('/api/similar-questions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ subject: email.subject, body: email.body }),
    }).then(r => r.json()).then(d => setSimilarData(d.questions)).catch(() => {}).finally(() => setSimilarLoading(false));
  }, [email?.id]);

  const baseTabs = [
    { key: 'crm', label: 'CRM' },
    { key: 'clq', label: 'CLQ' },
    { key: 'clo', label: 'CLO' },
    { key: 'similar', label: 'Similar Q' },
  ];
  const pdfTabs = (quickOverviewDocs || []).map(f => ({
    key: `pdf_${f}`, label: f.replace(/\.pdf$/i, '').slice(0, 12),
  }));
  const tabs = [...baseTabs, ...pdfTabs];

  const tabStyle = (active) => ({
    padding: '8px 14px',
    fontSize: '12px',
    fontWeight: active ? 600 : 400,
    color: active ? C.brand : C.textSecondary,
    background: active ? C.white : 'transparent',
    border: 'none',
    borderBottom: active ? `2px solid ${C.brand}` : '2px solid transparent',
    cursor: 'pointer',
    transition: 'all 0.15s',
    fontFamily: 'inherit',
    whiteSpace: 'nowrap',
  });

  const cardStyle = {
    background: C.white,
    border: `1px solid ${C.border}`,
    borderRadius: '8px',
    padding: '12px 14px',
    marginBottom: '8px',
  };

  const fieldRow = (label, value, highlight) => (
    <div key={label} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '4px 0', borderBottom: `1px solid ${C.bgApp}` }}>
      <span style={{ fontSize: '11px', color: C.textSecondary }}>{label}</span>
      <span style={{ fontSize: '11px', color: highlight ? C.brand : C.textPrimary, fontWeight: highlight ? 600 : 400 }}>{value}</span>
    </div>
  );

  const renderCRM = () => {
    if (crmLoading) return <div style={S.emptyState}><span className="spinner" /><div style={{ fontSize: '12px' }}>Loading CRM data…</div></div>;
    if (!crmData) return <div style={S.emptyState}><div style={{ fontSize: '12px', color: C.textSecondary }}>No CRM data available</div></div>;
    return (
      <div style={{ padding: '10px', overflowY: 'auto', flex: 1 }}>
        <div style={cardStyle}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: C.brand, marginBottom: '8px' }}>Customer Information</div>
          {fieldRow('Name', crmData.name)}
          {fieldRow('Email', crmData.email)}
          {fieldRow('Company', crmData.company, true)}
          {fieldRow('Account #', crmData.account_number)}
          {fieldRow('Phone', crmData.phone)}
          {fieldRow('Region', crmData.region)}
        </div>
        <div style={cardStyle}>
          <div style={{ fontSize: '12px', fontWeight: 700, color: C.brand, marginBottom: '8px' }}>Contract Details</div>
          {fieldRow('Status', crmData.contract_status, true)}
          {fieldRow('Type', crmData.contract_type)}
          {fieldRow('Expiry', crmData.contract_expiry)}
          {fieldRow('Account Manager', crmData.account_manager)}
          {fieldRow('Payment Terms', crmData.payment_terms)}
          {fieldRow('Orders YTD', crmData.total_orders_ytd)}
          {fieldRow('Last Contact', crmData.last_contact)}
        </div>
        {crmData.notes && (
          <div style={cardStyle}>
            <div style={{ fontSize: '12px', fontWeight: 700, color: C.brand, marginBottom: '6px' }}>Notes</div>
            <div style={{ fontSize: '11px', color: C.textSecondary, lineHeight: 1.5 }}>{crmData.notes}</div>
          </div>
        )}
      </div>
    );
  };

  const renderCLQ = () => {
    if (clqLoading) return <div style={S.emptyState}><span className="spinner" /><div style={{ fontSize: '12px' }}>Loading CLQ data…</div></div>;
    if (!clqData) return <div style={S.emptyState}><div style={{ fontSize: '12px', color: C.textSecondary }}>No CLQ data available</div></div>;
    const matrices = clqData.matrices || [];
    if (matrices.length === 0) return <div style={S.emptyState}><div style={{ fontSize: '12px', color: C.textSecondary }}>No quotations found</div></div>;
    return (
      <div style={{ padding: '10px', overflowY: 'auto', flex: 1 }}>
        {matrices.map((matrix, mi) => (
          <div key={mi} style={{ marginBottom: '14px' }}>
            <div style={{
              display: 'flex', alignItems: 'center', gap: '8px',
              padding: '8px 12px', marginBottom: '6px',
              background: '#FFF4E6', borderRadius: '6px',
              borderLeft: `3px solid ${C.warning}`,
            }}>
              <span style={{ fontSize: '11px', fontWeight: 700, color: C.textPrimary }}>{matrix.code}</span>
              <span style={{ fontSize: '12px', fontWeight: 600, color: C.textPrimary }}>{matrix.name}</span>
              <span style={{
                marginLeft: 'auto', fontSize: '10px', color: C.textTertiary,
                background: C.bgApp, padding: '2px 6px', borderRadius: '4px',
              }}>{matrix.tests.length} test{matrix.tests.length !== 1 ? 's' : ''}</span>
            </div>
            <div style={{ border: `1px solid ${C.border}`, borderRadius: '6px', overflow: 'hidden' }}>
              <div style={{
                display: 'grid', gridTemplateColumns: '60px 1fr 70px',
                padding: '6px 10px', background: C.bgApp,
                borderBottom: `1px solid ${C.border}`,
                fontSize: '10px', fontWeight: 600, color: C.textSecondary,
              }}>
                <span>Code</span>
                <span>Name</span>
                <span style={{ textAlign: 'right' }}>Price</span>
              </div>
              {matrix.tests.map((t, ti) => (
                <div key={ti} style={{
                  display: 'grid', gridTemplateColumns: '60px 1fr 70px',
                  padding: '6px 10px', fontSize: '11px',
                  borderBottom: ti < matrix.tests.length - 1 ? `1px solid ${C.bgApp}` : 'none',
                  background: ti % 2 === 0 ? 'white' : '#FAFAFA',
                }}>
                  <span style={{ fontFamily: 'monospace', fontSize: '10px', color: C.brand, fontWeight: 500 }}>{t.code}</span>
                  <span style={{ color: C.textPrimary }} title={t.external_name}>{t.name}</span>
                  <span style={{ textAlign: 'right', fontWeight: 500, color: C.textPrimary }}>€ {t.price.toFixed(2)}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderSimilarQuestions = () => {
    if (similarLoading) {
      return (
        <div style={S.emptyState}>
          <span className="spinner" />
          <div style={{ fontSize: '12px', color: C.textSecondary }}>Finding similar questions…</div>
        </div>
      );
    }
    if (!similarData || similarData.length === 0) {
      return (
        <div style={S.emptyState}>
          <div style={{ fontSize: '12px', color: C.textSecondary }}>No similar questions found</div>
          <div style={{ fontSize: '11px', color: C.textTertiary }}>Past questions matching this email will appear here</div>
        </div>
      );
    }
    return (
      <div style={{ padding: '10px', overflowY: 'auto', flex: 1 }}>
        {similarData.map((q, i) => {
          const isExpanded = expandedSimilar[i];
          return (
          <div key={i} style={{
            ...cardStyle,
            borderLeft: `3px solid ${q.similarity >= 80 ? '#16A34A' : q.similarity >= 60 ? C.warning : C.border}`,
            cursor: 'pointer',
          }} onClick={() => setExpandedSimilar(prev => ({ ...prev, [i]: !prev[i] }))}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span style={{ fontSize: '10px', color: C.textTertiary, transition: 'transform 0.2s', transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}>▶</span>
                <span style={{ fontSize: '10px', fontWeight: 600, color: C.brand }}>{q.id}</span>
              </div>
              <span style={{
                fontSize: '10px', fontWeight: 600, padding: '1px 6px', borderRadius: '4px',
                background: q.similarity >= 80 ? '#DCFCE7' : q.similarity >= 60 ? '#FEF3C7' : C.bgApp,
                color: q.similarity >= 80 ? '#16A34A' : q.similarity >= 60 ? '#D97706' : C.textSecondary,
              }}>{q.similarity}% match</span>
            </div>
            <div style={{ fontSize: '11px', fontWeight: 600, color: C.textPrimary, marginBottom: '3px' }}>{q.subject}</div>
            <div style={{ fontSize: '10px', color: C.textTertiary, marginBottom: '4px' }}>
              {q.sender} · {q.date} · <span style={{ color: q.status === 'Resolved' ? '#16A34A' : C.warning }}>{q.status}</span>
            </div>

            {!isExpanded && (
              <div style={{ fontSize: '11px', color: C.textSecondary, lineHeight: 1.4 }}>{q.snippet}</div>
            )}

            {isExpanded && (
              <div style={{ marginTop: '8px', borderTop: `1px solid ${C.bgApp}`, paddingTop: '8px' }} onClick={e => e.stopPropagation()}>
                {/* Thread messages */}
                {(q.thread || [{ sender: q.sender, date: q.date, body: q.snippet }]).map((msg, mi) => (
                  <div key={mi} style={{
                    padding: '8px 10px', marginBottom: '6px',
                    background: mi % 2 === 0 ? '#F8FAFC' : '#FFF7ED',
                    borderRadius: '6px', borderLeft: `2px solid ${mi % 2 === 0 ? C.brand : C.accent}`,
                  }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ fontSize: '10px', fontWeight: 600, color: C.textPrimary }}>{msg.sender}</span>
                      <span style={{ fontSize: '10px', color: C.textTertiary }}>{msg.date}</span>
                    </div>
                    <div style={{ fontSize: '11px', color: C.textSecondary, lineHeight: 1.5 }}>{msg.body}</div>
                  </div>
                ))}
                {q.response_summary && (
                  <div style={{
                    fontSize: '10px', color: C.textPrimary, background: C.bgApp,
                    padding: '6px 8px', borderRadius: '4px', lineHeight: 1.4, marginTop: '4px',
                  }}>
                    <strong>Summary:</strong> {q.response_summary}
                  </div>
                )}
              </div>
            )}
          </div>
          );
        })}
      </div>
    );
  };

  const handleCloSearch = async () => {
    const q = cloQuery.trim();
    if (!q) return;
    setCloLoading(true);
    setCloResults(null);
    try {
      const res = await fetch('/api/clo-search', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      setCloResults(data);
    } catch (err) { console.error('CLO search error:', err); }
    finally { setCloLoading(false); }
  };

  const renderCLO = () => {
    const isSearchMetaField = (key) => String(key || '').startsWith('@search.');

    const isEmptyValue = (value) => {
      if (value === null || value === undefined) return true;
      if (typeof value === 'string' && value.trim() === '') return true;
      if (Array.isArray(value) && value.length === 0) return true;
      return false;
    };

    const formatCloValue = (value) => {
      if (value === null || value === undefined) return '-';
      if (Array.isArray(value)) return value.join(', ');
      if (typeof value === 'object') {
        try {
          return JSON.stringify(value);
        } catch (e) {
          return String(value);
        }
      }
      return String(value);
    };

    const getFieldPriority = (fieldName) => {
      const k = String(fieldName || '').toLowerCase();
      if (k.includes('test_code') || k.includes('test code') || k === 'cicode') return 1;
      if (k.includes('name')) return 2;
      if (k.includes('matrix')) return 3;
      if (k.includes('container') || k.includes('tsc') || k.includes('barcode')) return 4;
      if (k.includes('lod') || k.includes('loq') || k.includes('mloq') || k.includes('reporting_limit') || k.includes('limit')) return 5;
      if (k.includes('method') || k.includes('parameter')) return 6;
      if (k.includes('preservation') || k.includes('tat') || k.includes('turnaround')) return 7;
      return 99;
    };

    const getDisplayEntries = (record) => {
      const entries = Object.entries(record || {}).filter(([k, v]) => !isSearchMetaField(k) && !isEmptyValue(v));
      entries.sort((a, b) => {
        const pa = getFieldPriority(a[0]);
        const pb = getFieldPriority(b[0]);
        if (pa !== pb) return pa - pb;
        return String(a[0]).localeCompare(String(b[0]));
      });
      return entries;
    };

    return (
      <div style={{ padding: '10px', overflowY: 'auto', flex: 1, display: 'flex', flexDirection: 'column', gap: '10px' }}>
        {/* Search bar */}
        <div style={{ display: 'flex', gap: '4px' }}>
          <input style={{ ...S.input, flex: 1, fontSize: '11px' }} placeholder="Search all lab indexes…"
            value={cloQuery} onChange={e => setCloQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') handleCloSearch(); }} />
          <button style={S.btnPrimary(cloLoading)} onClick={handleCloSearch} disabled={cloLoading}>
            {cloLoading ? '…' : 'Search'}
          </button>
        </div>

        {cloLoading && <div style={S.emptyState}><span className="spinner" /><div style={{ fontSize: '12px' }}>Searching indexes…</div></div>}

        {cloResults && !cloLoading && (
          <>
            {(cloResults.sections || []).map((section, si) => (
              <CollapsibleSection key={si} title={section.title} count={section.results.length}>
                {section.results.map((r, ri) => {
                  const displayEntries = getDisplayEntries(r);
                  return (
                  <div key={ri} style={{ ...cardStyle, padding: '8px 10px' }}>
                    {displayEntries.length > 0 ? (
                      displayEntries.map(([k, v]) => (
                        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', padding: '3px 0', borderBottom: `1px solid ${C.bgApp}` }}>
                          <span style={{ fontSize: '10px', color: C.textSecondary, flexShrink: 0 }}>{k}</span>
                          <span style={{ fontSize: '10px', color: C.textPrimary, maxWidth: '68%', textAlign: 'right', overflowWrap: 'anywhere' }}>
                            {formatCloValue(v)}
                          </span>
                        </div>
                      ))
                    ) : (
                      Object.entries(r || {}).map(([k, v]) => (
                        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '8px', padding: '3px 0', borderBottom: `1px solid ${C.bgApp}` }}>
                          <span style={{ fontSize: '10px', color: C.textSecondary, flexShrink: 0 }}>{k}</span>
                          <span style={{ fontSize: '10px', color: C.textPrimary, maxWidth: '68%', textAlign: 'right', overflowWrap: 'anywhere' }}>
                            {formatCloValue(v)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                );})}
              </CollapsibleSection>
            ))}
            {(!cloResults.sections || cloResults.sections.length === 0) && (
              <div style={S.emptyState}><div style={{ fontSize: '12px', color: C.textSecondary }}>No results found</div></div>
            )}
          </>
        )}

        {!cloResults && !cloLoading && (
          <div style={S.emptyState}>
            <div style={{ fontSize: '12px', color: C.textSecondary }}>Search across all lab data indexes</div>
            <div style={{ fontSize: '11px', color: C.textTertiary }}>Test Portfolio · Sample Logistics · TAT · Containers</div>
          </div>
        )}
      </div>
    );
  };

  const renderPdfTab = (filename) => (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <iframe
        src={`/api/quick-overview/${encodeURIComponent(filename)}`}
        style={{ flex: 1, border: 'none', width: '100%' }}
        title={filename}
      />
    </div>
  );

  return (
    <aside style={{ ...S.draftPanel, width }}>
      {/* Tab bar */}
      <div style={{
        display: 'flex', borderBottom: `1px solid ${C.border}`,
        background: C.bgApp, flexShrink: 0, overflowX: 'auto',
      }}>
        {tabs.map(t => (
          <button key={t.key} style={tabStyle(activeTab === t.key)} onClick={() => setActiveTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
        {!email && activeTab !== 'clo' && !activeTab.startsWith('pdf_') ? (
          <div style={S.emptyState}>
            <div style={{ fontSize: '12px', color: C.textSecondary }}>Select an email to view details</div>
          </div>
        ) : (
          <>
            {activeTab === 'crm' && renderCRM()}
            {activeTab === 'clq' && renderCLQ()}
            {activeTab === 'similar' && renderSimilarQuestions()}
            {activeTab === 'clo' && renderCLO()}
            {activeTab.startsWith('pdf_') && renderPdfTab(activeTab.replace('pdf_', ''))}
          </>
        )}
      </div>
    </aside>
  );
};

// =============================
// EDITABLE DRAFT PANEL
// =============================

const EditableDraftPanel = ({
  label, labelColor,
  tokensUsed,
  estimatedSpend,
  htmlContent, onSend,
  tools, reasoningSummary,
  processingState, toolCount,
  width,
  emailSender, emailSubject,
  emailId,
  quickAttachments,
}) => {
  const editorRef = useRef(null);
  const fileInputRef = useRef(null);
  const [feedbackNote, setFeedbackNote] = useState('');
  const [sendHov, setSendHov] = useState(false);
  const [attachments, setAttachments] = useState([]);
  const [toField, setToField] = useState(emailSender || '');
  const [ccField, setCcField] = useState('');
  const [subjectField, setSubjectField] = useState(emailSubject ? `RE: ${emailSubject}` : '');
  const contentSetRef = useRef(false);

  const handleFiles = (e) => {
    const files = Array.from(e.target.files || []);
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const base64 = reader.result.split(',')[1];
        setAttachments(prev => [...prev, { name: file.name, mime: file.type || 'application/octet-stream', data: base64, size: file.size }]);
      };
      reader.readAsDataURL(file);
    });
    e.target.value = '';
  };

  // Reset editor when switching emails
  useEffect(() => {
    contentSetRef.current = false;
    if (editorRef.current) editorRef.current.innerHTML = '';
  }, [emailId]);

  // Set content when draft arrives (only once per email)
  useEffect(() => {
    if (editorRef.current && htmlContent && !contentSetRef.current) {
      editorRef.current.innerHTML = htmlContent;
      contentSetRef.current = true;
    }
  }, [htmlContent]);

  // Reset contentSetRef when content is cleared (new generation)
  useEffect(() => {
    if (!htmlContent) {
      contentSetRef.current = false;
    }
  }, [htmlContent]);

  // Update toField when emailSender prop changes (e.g. switching emails)
  useEffect(() => { setToField(emailSender || ''); }, [emailSender]);

  // Update subjectField when emailSubject prop changes
  useEffect(() => { setSubjectField(emailSubject ? `RE: ${emailSubject}` : ''); }, [emailSubject]);

  const handleSend = () => {
    const finalHtml = editorRef.current?.innerHTML || '';
    onSend(finalHtml, feedbackNote, attachments, toField, ccField, subjectField);
  };

  // Determine what to show
  const isIdle = processingState === 'idle';
  const isLoading = processingState === 'loading' && !htmlContent;
  const hasContent = !!htmlContent;
  const formattedTokens = Number.isFinite(tokensUsed) ? tokensUsed.toLocaleString() : '--';
  const formattedSpend = Number.isFinite(estimatedSpend) ? `$${estimatedSpend.toFixed(4)}` : '$--';
  const tokenChipStyle = {
    display: 'inline-flex',
    alignItems: 'center',
    border: '1px solid transparent',
    borderRadius: '999px',
    background: C.brandLight,
    color: C.brand,
    fontSize: '10px',
    fontWeight: 700,
    padding: '2px 7px',
    lineHeight: 1.2,
    whiteSpace: 'nowrap',
  };
  const spendChipStyle = {
    ...tokenChipStyle,
    background: '#FFF1E8',
    color: '#9A3412',
  };

  return (
    <aside style={{ ...S.draftPanel, width }}>
      {/* Header */}
      <div style={S.draftPanelHeader}>
        <div style={{ ...S.draftPanelTitle, color: labelColor || C.accent, minWidth: 0 }}>
          <IconStar size={10} />
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{label}</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          <span style={tokenChipStyle}>Tokens: {formattedTokens}</span>
          <span style={spendChipStyle}>Spend: {formattedSpend}</span>
          {hasContent && (
            <ReasoningInfo tools={tools} summary={reasoningSummary} />
          )}
          {processingState === 'loading' && !hasContent && (
            <span style={{ fontSize: '10px', color: C.textTertiary }}>
              Generating…
            </span>
          )}
        </div>
      </div>

      {/* Editable To / CC + subject */}
      <RecipientFields to={toField} setTo={setToField} cc={ccField} setCc={setCcField} compact />
      <div style={{ padding: '3px 10px 5px', borderBottom: `1px solid ${C.border}`, background: 'white', flexShrink: 0, display: 'flex', alignItems: 'center', gap: '4px' }}>
        <span style={{ fontSize: '11px', color: C.textTertiary, flexShrink: 0 }}>Subj:</span>
        <input
          type="text"
          value={subjectField}
          onChange={e => setSubjectField(e.target.value)}
          style={{
            flex: 1, border: 'none', outline: 'none', background: 'transparent',
            fontSize: '11px', color: C.textPrimary, fontFamily: 'inherit',
            padding: '1px 0', minWidth: 0,
          }}
        />
      </div>

      {/* IDLE state */}
      {isIdle && (
        <div style={S.emptyState}>
          <IconStar size={24} />
          <div style={{ fontSize: '12px', fontWeight: 500 }}>No draft yet</div>
          <div style={{ fontSize: '11px' }}>Click "Generate Draft"</div>
        </div>
      )}

      {/* LOADING — draft is being generated */}
      {isLoading && (
        <div style={S.emptyState}>
          <span className="spinner" style={{ width: '18px', height: '18px' }} />
          <div style={{ fontSize: '12px', fontWeight: 500 }}>Generating…</div>
          {toolCount > 0 && (
            <div style={{ fontSize: '11px', color: C.textSecondary }}>
              {toolCount} database {toolCount === 1 ? 'query' : 'queries'} completed
            </div>
          )}
        </div>
      )}

      {/* CONTENT READY — editable draft */}
      {hasContent && (
        <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
          {/* Editor area */}
          <div style={{ padding: '8px 10px 0', display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
            <RichToolbar editorRef={editorRef} onAttach={(file) => {
              if (file instanceof File) {
                const reader = new FileReader();
                reader.onload = () => {
                  const base64 = reader.result.split(',')[1];
                  setAttachments(prev => [...prev, { name: file.name, mime: file.type || 'application/octet-stream', data: base64, size: file.size }]);
                };
                reader.readAsDataURL(file);
              } else { fileInputRef.current?.click(); }
            }} quickAttachments={quickAttachments} />
            <input ref={fileInputRef} type="file" multiple style={{ display: 'none' }} onChange={handleFiles} />
            <div
              ref={editorRef}
              className="rich-editor"
              contentEditable
              suppressContentEditableWarning
              style={{
                flex: 1,
                minHeight: '0',
                overflowY: 'auto',
                border: `1px solid ${C.border}`,
                borderRadius: '0 0 6px 6px',
                padding: '10px 12px',
                fontSize: '13px',
                lineHeight: 1.6,
                color: C.textPrimary,
                outline: 'none',
                backgroundColor: 'white',
                fontFamily: 'inherit',
              }}
            />
            {/* Writing agent */}
            <WritingAgent editorRef={editorRef} />
          </div>

          {/* Attachments (display only — button is in toolbar) */}
          <AttachmentBar attachments={attachments} setAttachments={setAttachments} compact />

          {/* Feedback section — always visible */}
          <div style={{ padding: '4px 10px 0', flexShrink: 0 }}>
            <div style={{ fontSize: '11px', color: C.textTertiary, marginBottom: '3px' }}>Optional feedback</div>
            <textarea
              style={{ ...S.notesTextarea, minHeight: '74px', fontSize: '11px', marginBottom: '4px', borderRadius: '8px' }}
              rows={3}
              placeholder="What could be improved?"
              value={feedbackNote}
              onChange={e => setFeedbackNote(e.target.value)}
            />
          </div>

          {/* Send button */}
          <div style={{
            padding: '8px 10px',
            borderTop: `1px solid ${C.border}`,
            background: 'white',
            flexShrink: 0,
          }}>
            <button style={{ ...S.btnPrimary(sendHov), width: '100%', justifyContent: 'center', padding: '7px 14px', fontSize: '12px' }}
              onClick={handleSend}
              onMouseEnter={() => setSendHov(true)} onMouseLeave={() => setSendHov(false)}>
              <IconSend /> Send This Draft
            </button>
          </div>
        </div>
      )}
    </aside>
  );
};

// =============================
// SETTINGS MODAL
// =============================

const SettingsModal = ({ onClose, users, setUsers, currentUser, quickAttachments, refreshQuickAttachments, quickOverviewDocs, refreshQuickOverviewDocs, availableModels, autoDraftModel, setAutoDraftModel }) => {
  const [activeSection, setActiveSection] = useState('users');
  const [newUserName, setNewUserName] = useState('');
  const [newUserColor, setNewUserColor] = useState('#3B82F6');
  const [uploading, setUploading] = useState(false);
  const [signatureDraft, setSignatureDraft] = useState('');
  const signatureEditorRef = useRef(null);
  const signatureFileInputRef = useRef(null);

  const sectionBtn = (key, label) => ({
    padding: '8px 14px', fontSize: '12px', fontWeight: activeSection === key ? 600 : 400,
    color: activeSection === key ? C.brand : C.textSecondary,
    background: activeSection === key ? C.brandLight : 'transparent',
    border: 'none', cursor: 'pointer', borderRadius: '6px', textAlign: 'left',
    fontFamily: 'inherit', transition: 'all 0.15s', whiteSpace: 'nowrap',
  });

  const addUser = () => {
    if (!newUserName.trim()) return;
    setUsers(prev => [...prev, { name: newUserName.trim(), color: newUserColor, signature: '' }]);
    setNewUserName('');
    setNewUserColor('#3B82F6');
  };

  const removeUser = (idx) => setUsers(prev => prev.filter((_, i) => i !== idx));

  const handleUploadQuickAttachment = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      await fetch('/api/quick-attachments/upload', { method: 'POST', body: formData });
      refreshQuickAttachments();
    } catch (err) { console.error('Upload error:', err); }
    finally { setUploading(false); e.target.value = ''; }
  };

  const handleDeleteQuickAttachment = async (filename) => {
    try {
      await fetch(`/api/quick-attachments/${encodeURIComponent(filename)}`, { method: 'DELETE' });
      refreshQuickAttachments();
    } catch (err) { console.error('Delete error:', err); }
  };

  const handleUploadQuickOverview = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);
    try {
      await fetch('/api/quick-overview/upload', { method: 'POST', body: formData });
      refreshQuickOverviewDocs();
    } catch (err) { console.error('Upload error:', err); }
    finally { setUploading(false); e.target.value = ''; }
  };

  const handleDeleteQuickOverview = async (filename) => {
    try {
      await fetch(`/api/quick-overview/${encodeURIComponent(filename)}`, { method: 'DELETE' });
      refreshQuickOverviewDocs();
    } catch (err) { console.error('Delete error:', err); }
  };

  useEffect(() => {
    const activeUser = users.find(u => u.name === currentUser);
    const signatureHtml = activeUser?.signature || '';
    setSignatureDraft(signatureHtml);
    if (activeSection === 'signature' && signatureEditorRef.current) {
      signatureEditorRef.current.innerHTML = signatureHtml;
    }
  }, [currentUser, users, activeSection]);

  const handleSignatureAttach = (file) => {
    if (!(file instanceof File)) {
      signatureFileInputRef.current?.click();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!signatureEditorRef.current) return;
      signatureEditorRef.current.focus();
      document.execCommand('insertHTML', false, `<img src="${dataUrl}" alt="signature-image" style="max-width:220px;height:auto;display:block;margin:4px 0;" />`);
      setSignatureDraft(signatureEditorRef.current.innerHTML || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSignatureFiles = (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length > 0) handleSignatureAttach(files[0]);
    e.target.value = '';
  };

  const saveSignature = () => {
    const signatureHtml = signatureEditorRef.current?.innerHTML || signatureDraft || '';
    setUsers(prev => prev.map(u => (
      u.name === currentUser
        ? { ...u, signature: signatureHtml }
        : u
    )));
    setSignatureDraft(signatureHtml);
  };

  return (
    <div style={S.modalOverlay} onClick={onClose}>
      <div style={{ ...S.modal, width: '760px', height: '80vh', maxHeight: '80vh', flexDirection: 'row', gap: '0', padding: '0', overflow: 'hidden' }} onClick={e => e.stopPropagation()}>
        {/* Sidebar */}
        <div style={{ width: '220px', borderRight: `1px solid ${C.border}`, padding: '16px 10px', display: 'flex', flexDirection: 'column', gap: '4px', background: C.bgApp, flexShrink: 0 }}>
          <div style={{ fontSize: '14px', fontWeight: 700, color: C.textPrimary, padding: '4px 8px', marginBottom: '8px' }}>Settings</div>
          <button style={sectionBtn('users', 'Users')} onClick={() => setActiveSection('users')}>👥 Users</button>
          <button style={sectionBtn('autodraft', 'Auto-Draft Model')} onClick={() => setActiveSection('autodraft')}>🤖 Auto-Draft Model</button>
          <button style={sectionBtn('quickattach', 'Quick Attachments')} onClick={() => setActiveSection('quickattach')}>📎 Quick Attachments</button>
          <button style={sectionBtn('quickoverview', 'Quick Overview')} onClick={() => setActiveSection('quickoverview')}>📄 Quick Overview</button>
          <button style={sectionBtn('signature', 'Signature')} onClick={() => setActiveSection('signature')}>✍️ Signature</button>
        </div>
        {/* Content */}
        <div style={{ flex: 1, minHeight: 0, padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div style={{ fontSize: '15px', fontWeight: 700, color: C.textPrimary }}>
              {activeSection === 'users'
                ? 'Users'
                : activeSection === 'autodraft'
                  ? 'Auto-Draft Model'
                  : activeSection === 'quickattach'
                    ? 'Quick Attachments'
                    : activeSection === 'quickoverview'
                      ? 'Quick Overview Documents'
                      : 'Email Signature'}
            </div>
            <button onClick={onClose} style={{ background: 'none', border: 'none', fontSize: '18px', cursor: 'pointer', color: C.textTertiary }}>✕</button>
          </div>

          {activeSection === 'autodraft' && (
            <>
              <div style={{ fontSize: '12px', color: C.textSecondary }}>Choose which AI model is used when the poller automatically generates drafts for incoming emails.</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {(availableModels || []).map(m => (
                  <label key={m.value} style={{
                    display: 'flex', alignItems: 'center', gap: '10px',
                    padding: '10px 12px', border: `1px solid ${autoDraftModel === m.value ? C.brand : C.border}`,
                    borderRadius: '8px', background: autoDraftModel === m.value ? C.brandLight : 'white',
                    cursor: 'pointer', transition: 'all 0.15s',
                  }}>
                    <input
                      type="radio" name="autoDraftModel"
                      value={m.value} checked={autoDraftModel === m.value}
                      onChange={() => {
                        setAutoDraftModel(m.value);
                        fetch('/api/settings/auto-draft-model', {
                          method: 'PUT',
                          headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${JSON.parse(sessionStorage.getItem(AUTH_SESSION_KEY) || '{}').token || ''}` },
                          body: JSON.stringify({ model: m.value }),
                        }).catch(err => console.error('Failed to set auto-draft model:', err));
                      }}
                      style={{ accentColor: C.brand }}
                    />
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 600, color: C.textPrimary }}>{m.label}</div>
                      <div style={{ fontSize: '11px', color: C.textSecondary }}>{m.slot?.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}</div>
                    </div>
                  </label>
                ))}
              </div>
            </>
          )}

          {activeSection === 'users' && (
            <>
              <div style={{ fontSize: '12px', color: C.textSecondary }}>Manage team members who can be assigned emails.</div>
              {users.map((u, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', border: `1px solid ${C.border}`, borderRadius: '6px', background: 'white' }}>
                  <div style={{ width: '12px', height: '12px', borderRadius: '50%', background: u.color, flexShrink: 0 }} />
                  <span style={{ flex: 1, fontSize: '13px', color: C.textPrimary }}>{u.name}</span>
                  <button onClick={() => removeUser(i)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.textTertiary, fontSize: '14px' }}>✕</button>
                </div>
              ))}
              <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                <input style={{ ...S.input, flex: 1 }} placeholder="New user name…" value={newUserName} onChange={e => setNewUserName(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') addUser(); }} />
                <input type="color" value={newUserColor} onChange={e => setNewUserColor(e.target.value)}
                  style={{ width: '32px', height: '32px', border: 'none', cursor: 'pointer', background: 'none' }} />
                <button style={S.btnPrimary(false)} onClick={addUser}>Add</button>
              </div>
            </>
          )}

          {activeSection === 'quickattach' && (
            <>
              <div style={{ fontSize: '12px', color: C.textSecondary }}>Upload files that can be quickly attached to email drafts from the toolbar.</div>
              {(quickAttachments || []).map((f, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', border: `1px solid ${C.border}`, borderRadius: '6px', background: 'white' }}>
                  <span style={{ flex: 1, fontSize: '12px', color: C.textPrimary }}>📎 {f}</span>
                  <button onClick={() => handleDeleteQuickAttachment(f)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.error, fontSize: '12px' }}>Delete</button>
                </div>
              ))}
              <div>
                <label style={{ ...S.btnSecondary(false), display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                  📎 Upload File
                  <input type="file" style={{ display: 'none' }} onChange={handleUploadQuickAttachment}
                    accept=".pdf,.xlsx,.xls,.docx,.doc,.png,.jpg,.jpeg" />
                </label>
                {uploading && <span style={{ fontSize: '11px', color: C.textTertiary, marginLeft: '8px' }}>Uploading…</span>}
              </div>
            </>
          )}

          {activeSection === 'quickoverview' && (
            <>
              <div style={{ fontSize: '12px', color: C.textSecondary }}>Upload PDF documents that appear as tabs in the Info Panel for quick reference.</div>
              {(quickOverviewDocs || []).map((f, i) => (
                <div key={i} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 10px', border: `1px solid ${C.border}`, borderRadius: '6px', background: 'white' }}>
                  <span style={{ flex: 1, fontSize: '12px', color: C.textPrimary }}>📄 {f}</span>
                  <button onClick={() => handleDeleteQuickOverview(f)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: C.error, fontSize: '12px' }}>Delete</button>
                </div>
              ))}
              <div>
                <label style={{ ...S.btnSecondary(false), display: 'inline-flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
                  📄 Upload PDF
                  <input type="file" style={{ display: 'none' }} onChange={handleUploadQuickOverview} accept=".pdf" />
                </label>
                {uploading && <span style={{ fontSize: '11px', color: C.textTertiary, marginLeft: '8px' }}>Uploading…</span>}
              </div>
            </>
          )}

          {activeSection === 'signature' && (
            <>
              <div style={{ fontSize: '12px', color: C.textSecondary }}>
                Configure your personal signature for generated drafts ({currentUser}).
              </div>
              <div style={{ border: `1px solid ${C.border}`, borderRadius: '8px', overflow: 'hidden', background: C.white }}>
                <RichToolbar editorRef={signatureEditorRef} onAttach={handleSignatureAttach} quickAttachments={quickAttachments} />
                <input ref={signatureFileInputRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleSignatureFiles} />
                <div
                  ref={signatureEditorRef}
                  contentEditable
                  suppressContentEditableWarning
                  onInput={() => setSignatureDraft(signatureEditorRef.current?.innerHTML || '')}
                  style={{
                    minHeight: '220px',
                    maxHeight: '340px',
                    overflowY: 'auto',
                    padding: '10px 12px',
                    fontSize: '13px',
                    lineHeight: 1.55,
                    outline: 'none',
                    color: C.textPrimary,
                  }}
                />
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button style={S.btnPrimary(false)} onClick={saveSignature}>Save Signature</button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

// =============================
// CONTEXT MENU (right-click assignment)
// =============================

const ContextMenu = ({ x, y, users, onAssign, onClose }) => {
  const ref = useRef(null);
  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [onClose]);

  return (
    <div ref={ref} style={{
      position: 'fixed', left: x, top: y, zIndex: 500,
      background: 'white', border: `1px solid ${C.border}`, borderRadius: '8px',
      boxShadow: '0 4px 16px rgba(0,0,0,0.15)', minWidth: '180px',
      padding: '4px 0', fontSize: '12px',
    }}>
      <div style={{ padding: '6px 12px', fontWeight: 600, color: C.textSecondary, fontSize: '11px', borderBottom: `1px solid ${C.border}` }}>
        Assign to
      </div>
      {users.map((u, i) => (
        <div key={i} onClick={() => { onAssign(u.name); onClose(); }}
          style={{ padding: '7px 12px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', transition: 'background 0.1s' }}
          onMouseEnter={e => e.currentTarget.style.background = C.bgApp}
          onMouseLeave={e => e.currentTarget.style.background = 'white'}>
          <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: u.color, flexShrink: 0 }} />
          <span style={{ color: C.textPrimary }}>{u.name}</span>
        </div>
      ))}
      <div style={{ borderTop: `1px solid ${C.border}` }} />
      <div onClick={() => { onAssign(null); onClose(); }}
        style={{ padding: '7px 12px', cursor: 'pointer', color: C.textTertiary, transition: 'background 0.1s' }}
        onMouseEnter={e => e.currentTarget.style.background = C.bgApp}
        onMouseLeave={e => e.currentTarget.style.background = 'white'}>
        ✕ Unassign
      </div>
    </div>
  );
};

// =============================
// HEADER
// =============================

const Header = ({ authUser, onOpenSettings, onLogout, onBackToDashboard }) => (
  <header style={S.header}>
    <div style={S.brand}>
      <img src="/static/eurofins%20logo.png" alt="Eurofins" style={{ height: '32px', width: 'auto', display: 'block' }} />
      Eurofins ASM Agent
    </div>
    <div style={S.headerRight}>
      <button onClick={onBackToDashboard} style={{
        background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '6px',
        padding: '5px 10px', cursor: 'pointer', color: 'white', fontSize: '12px',
      }} title="Back to dashboard">Dashboard</button>
      <span style={{
        padding: '3px 8px',
        borderRadius: '12px',
        fontSize: '11px',
        background: 'rgba(255,255,255,0.15)',
        maxWidth: '250px',
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
      }}>{authUser?.first_name || authUser?.name} ({authUser?.email})</span>
      <button onClick={onOpenSettings} style={{
        background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '6px',
        padding: '4px 8px', cursor: 'pointer', color: 'white', fontSize: '14px',
      }} title="Settings">⚙️</button>
      <button onClick={onLogout} style={{
        background: 'rgba(255,255,255,0.15)', border: 'none', borderRadius: '6px',
        padding: '5px 10px', cursor: 'pointer', color: 'white', fontSize: '12px',
      }} title="Sign out">Sign out</button>
      <span style={{ padding: '3px 8px', background: 'rgba(255,255,255,0.15)', borderRadius: '12px', fontSize: '11px' }}>Demo</span>
    </div>
  </header>
);

// =============================
// TRI-PANEL DRAGGABLE DIVIDERS
// =============================

const useTriPanelDividers = (defaultPct1 = 34, defaultPct2 = 67) => {
  const [pct1, setPct1] = useState(defaultPct1);
  const [pct2, setPct2] = useState(defaultPct2);
  const [dragging, setDragging] = useState(null); // null, 1, or 2
  const containerRef = useRef(null);

  const pct1Ref = useRef(defaultPct1);
  const pct2Ref = useRef(defaultPct2);

  useEffect(() => { pct1Ref.current = pct1; }, [pct1]);
  useEffect(() => { pct2Ref.current = pct2; }, [pct2]);

  const onMouseDown1 = useCallback((e) => { e.preventDefault(); setDragging(1); }, []);
  const onMouseDown2 = useCallback((e) => { e.preventDefault(); setDragging(2); }, []);

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e) => {
      const container = containerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const rawPct = (x / rect.width) * 100;
      if (dragging === 1) {
        const clamped = Math.min(pct2Ref.current - 10, Math.max(15, rawPct));
        pct1Ref.current = clamped;
        setPct1(clamped);
      } else {
        const clamped = Math.min(90, Math.max(pct1Ref.current + 10, rawPct));
        pct2Ref.current = clamped;
        setPct2(clamped);
      }
    };
    const onUp = () => setDragging(null);
    document.addEventListener('mousemove', onMove);
    document.addEventListener('mouseup', onUp);
    return () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp); };
  }, [dragging]);

  return { pct1, pct2, containerRef, onMouseDown1, onMouseDown2, dragging };
};

// =============================
// MAIN APP
// =============================

const WorkspacePage = ({ authUser, allUsers, onLogout, onBackToDashboard, sessionToken }) => {
  const [emails, setEmails]               = useState(SAMPLE_EMAILS);
  const [selectedEmail, setSelectedEmail] = useState(null);
  const [searchQuery, setSearchQuery]     = useState('');
  const [activeTab, setActiveTab]         = useState('Inbox');
  const [showCompose, setShowCompose]     = useState(false);
  const [showFolderImport, setShowFolderImport] = useState(false);
  const [toast, setToast]                 = useState({ visible: false, message: '', color: undefined });

  // Manual response mode
  const [manualMode, setManualMode] = useState(false);

  // Entra / Graph mailbox state
  const [graphConnected, setGraphConnected] = useState(false);
  const [graphValidation, setGraphValidation] = useState(null);
  const [graphSyncing, setGraphSyncing] = useState(false);

  // Model selector
  const [selectedModel, setSelectedModel] = useState('');
  const [availableModels, setAvailableModels] = useState([]);

  // Auto-draft model (used by the background poller)
  const [autoDraftModel, setAutoDraftModel] = useState('');

  // Fetch available models and current auto-draft model from backend on mount
  useEffect(() => {
    fetch('/api/models')
      .then(res => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      })
      .then(models => {
        if (Array.isArray(models) && models.length > 0) {
          setAvailableModels(models);
          setSelectedModel(models[0].value);
        }
      })
      .catch(err => console.error('Failed to load models:', err));
    fetch('/api/settings/auto-draft-model')
      .then(res => res.ok ? res.json() : null)
      .then(data => { if (data?.model) setAutoDraftModel(data.model); })
      .catch(err => console.error('Failed to load auto-draft model:', err));
  }, []);

  // Draft state (single draft)
  const [processingState, setProcessingState] = useState('idle');
  const [toolCount, setToolCount]             = useState(0);
  const [draft, setDraft]                     = useState('');
  const [reasoningSummary, setReasoningSummary] = useState('');
  const [draftUsage, setDraftUsage] = useState({ tokensUsed: null, estimatedSpend: null, inputTokens: null, outputTokens: null });

  // Tool tracking for reasoning (i) popover
  const [tools, setTools] = useState([]);

  // Agent Activity tracking (for real-time flow visualization)
  const [agentActivity, setAgentActivity] = useState([]);
  const agentActivityRef = useRef([]);
  const agentIdCounter = useRef(0);

  // Draft cache: emailId → draft state snapshot
  const [draftCache, setDraftCache] = useState({});

  // Forward modal
  const [showForward, setShowForward] = useState(false);

  // Settings modal
  const [showSettings, setShowSettings] = useState(false);

  // Users + assignment
  const [users, setUsers] = useState(
    (allUsers || []).map(u => ({
      name: u.first_name || u.name,
      color: u.color || '#3B82F6',
      signature: u.signature || '',
    }))
  );
  const [currentUser, setCurrentUser] = useState(authUser?.first_name || authUser?.name || '');
  const [contextMenu, setContextMenu] = useState(null);

  useEffect(() => {
    const mapped = (allUsers || []).map(u => ({
      name: u.first_name || u.name,
      color: u.color || '#3B82F6',
      signature: u.signature || '',
    }));
    if (mapped.length > 0) {
      setUsers(mapped);
    }
    if (authUser?.first_name || authUser?.name) {
      setCurrentUser(authUser.first_name || authUser.name);
    }
  }, [allUsers, authUser]);

  // Quick Attachments & Quick Overview
  const [quickAttachments, setQuickAttachments] = useState([]);
  const [quickOverviewDocs, setQuickOverviewDocs] = useState([]);

  const fetchQuickAttachments = async () => {
    try { const r = await fetch('/api/quick-attachments'); const d = await r.json(); setQuickAttachments(d.files || []); } catch(e) { console.error(e); }
  };
  const fetchQuickOverviewDocs = async () => {
    try { const r = await fetch('/api/quick-overview'); const d = await r.json(); setQuickOverviewDocs(d.files || []); } catch(e) { console.error(e); }
  };
  useEffect(() => { fetchQuickAttachments(); fetchQuickOverviewDocs(); }, []);

  // --- Graph shared mailbox integration ---
  const validateGraphAccess = async () => {
    try {
      const res = await fetch('/api/graph/validate', {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = await res.json();
      setGraphValidation(data);
      setGraphConnected(!!data.ok);
      return data;
    } catch (err) {
      console.error('Graph validation failed:', err);
      setGraphConnected(false);
      return null;
    }
  };

  const syncGraphInbox = async (forceSync = false) => {
    if (!forceSync && !graphConnected) return;
    setGraphSyncing(true);
    try {
      const res = await fetch('/api/graph/inbox?top=25', {
        headers: { Authorization: `Bearer ${sessionToken}` },
      });
      const data = await res.json();
      if (data.emails && data.emails.length > 0) {
        const graphEmails = data.emails.map((msg, idx) => {
          let htmlBody = msg.html_body || '';
          // Rewrite cid: image references to proxy URLs
          const inlineAtts = msg.inline_attachments;
          if (inlineAtts && msg.graph_id) {
            Object.entries(inlineAtts).forEach(([cid, attId]) => {
              htmlBody = htmlBody.replace(
                new RegExp(`cid:${cid.replace(/[.*+?^${}()|[\\]\\\\]/g, '\\\\$&')}`, 'gi'),
                `/api/graph/attachment/${encodeURIComponent(msg.graph_id)}/${encodeURIComponent(attId)}`
              );
            });
          }
          return {
          id: msg.graph_id || `graph-${idx}`,
          sender: msg.sender,
          email: msg.email,
          subject: msg.subject,
          preview: (msg.body || msg.html_body || '').replace(/<[^>]+>/g, '').slice(0, 120),
          body: msg.body,
          htmlBody,
          time: msg.date ? new Date(msg.date).toLocaleString() : '',
          unread: !msg.is_read,
          attachments: msg.attachments || [],
          graph_id: msg.graph_id,
          draft_status: msg.draft_status,
          draft_content: msg.draft_content,
          draft_technical: msg.draft_technical,
          tokens_used: msg.tokens_used,
          input_tokens: msg.input_tokens,
          output_tokens: msg.output_tokens,
          estimated_cost: msg.estimated_cost,
          send_status: msg.send_status,
          processed_status: msg.processed_status,
          processed: msg.send_status === 'sent' || msg.processed_status === 'moved',
          source: 'graph',
          thread_id: msg.thread_id,
          message_id: msg.message_id,
          in_reply_to: msg.in_reply_to,
          date: msg.date,
        }});
        // Merge with existing emails (replace graph sourced, keep file-based)
        setEmails(prev => {
          const nonGraph = prev.filter(e => e.source !== 'graph');
          return [...graphEmails, ...nonGraph];
        });
        // Auto-update selectedEmail if it's a graph email that now has a draft ready
        const currentSelId = selectedEmailIdRef.current;
        if (currentSelId) {
          const updated = graphEmails.find(e => e.id === currentSelId);
          if (updated) {
            setSelectedEmail(prev => {
              if (!prev || prev.id !== currentSelId) return prev;
              // If draft just became ready, load it into the draft panel
              if (updated.draft_status === 'ready' && prev.draft_status !== 'ready' && updated.draft_content) {
                setProcessingState('ready');
                setDraft(updated.draft_content);
                setReasoningSummary(updated.draft_technical || '');
                setDraftUsage({
                  tokensUsed: Number.isFinite(updated.tokens_used) ? updated.tokens_used : null,
                  estimatedSpend: Number.isFinite(updated.estimated_cost) ? updated.estimated_cost : null,
                  inputTokens: Number.isFinite(updated.input_tokens) ? updated.input_tokens : null,
                  outputTokens: Number.isFinite(updated.output_tokens) ? updated.output_tokens : null,
                });
                setDraftCache(c => ({
                  ...c,
                  [currentSelId]: {
                    processingState: 'ready',
                    draft: updated.draft_content,
                    reasoningSummary: updated.draft_technical || '',
                    tokensUsed: Number.isFinite(updated.tokens_used) ? updated.tokens_used : null,
                    estimatedSpend: Number.isFinite(updated.estimated_cost) ? updated.estimated_cost : null,
                    inputTokens: Number.isFinite(updated.input_tokens) ? updated.input_tokens : null,
                    outputTokens: Number.isFinite(updated.output_tokens) ? updated.output_tokens : null,
                    toolCount: 0,
                    tools: [],
                    agentActivity: [],
                  },
                }));
              }
              return { ...prev, ...updated };
            });
          }
        }
        showToast(`Synced ${data.emails.length} emails from shared mailbox`, '#10B981');
      }
    } catch (err) {
      console.error('Graph inbox sync failed:', err);
      showToast('Failed to sync shared mailbox', '#DC2626');
    } finally {
      setGraphSyncing(false);
    }
  };

  // Check Graph access on mount if user is Entra-authenticated, then subscribe to SSE events
  const graphEventSourceRef = useRef(null);
  const graphSyncIntervalRef = useRef(null);
  useEffect(() => {
    if (authUser?.entra) {
      validateGraphAccess().then(result => {
        if (result?.ok) {
          syncGraphInbox(true);

          // Subscribe to server-sent events for real-time mailbox updates
          const es = new EventSource(`/api/graph/events?token=${encodeURIComponent(sessionToken)}`);
          graphEventSourceRef.current = es;
          es.onmessage = (e) => {
            try {
              const evt = JSON.parse(e.data);
              if (evt.type === 'new_email' || evt.type === 'draft_ready') {
                // Instant refresh when poller detects a new email or finishes a draft
                syncGraphInbox(true);
              }
            } catch {}
          };
          es.onerror = () => {
            // SSE disconnected — fall back to periodic polling
            if (!graphSyncIntervalRef.current) {
              graphSyncIntervalRef.current = setInterval(() => syncGraphInbox(), 15000);
            }
          };
        }
      });
    }
    return () => {
      if (graphEventSourceRef.current) graphEventSourceRef.current.close();
      if (graphSyncIntervalRef.current) clearInterval(graphSyncIntervalRef.current);
    };
  }, [authUser]);

  // Send email via Graph API
  const handleGraphSend = async (email, bodyHtml, toField = '', ccField = '', subjectField = '') => {
    // Parse comma/semicolon-separated recipient strings into arrays
    const parseRecipients = (s) => s ? s.split(/[,;]/).map(r => r.trim()).filter(Boolean) : [];
    const toList = parseRecipients(toField).length > 0 ? parseRecipients(toField) : [email.email];
    const ccList = parseRecipients(ccField);
    const finalSubject = subjectField || `Re: ${email.subject}`;
    try {
      const res = await fetch('/api/graph/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${sessionToken}`,
        },
        body: JSON.stringify({
          to: toList,
          cc: ccList.length > 0 ? ccList : undefined,
          subject: finalSubject,
          body_html: bodyHtml,
          reply_to_id: email.graph_id,
          graph_id: email.graph_id,
        }),
      });
      const data = await res.json();
      if (data.ok) {
        showToast('Email sent via shared mailbox', '#10B981');
        // Move to Processed
        if (email.graph_id) {
          try {
            const moveRes = await fetch('/api/graph/move-to-processed', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${sessionToken}`,
              },
              body: JSON.stringify({ graph_id: email.graph_id }),
            });
            const moveData = await moveRes.json();
            if (moveData.ok) {
              setEmails(prev => prev.map(e =>
                e.id === email.id ? { ...e, processed: true, send_status: 'sent', processed_status: 'moved' } : e
              ));
              showToast('Email moved to Processed folder', '#10B981');
            } else {
              console.error('Move to Processed failed:', moveData.error);
              showToast(`Sent, but move to Processed failed: ${moveData.error || 'Unknown'}`, '#F59E0B');
              setEmails(prev => prev.map(e =>
                e.id === email.id ? { ...e, send_status: 'sent' } : e
              ));
            }
          } catch (moveErr) {
            console.error('Move to Processed error:', moveErr);
            showToast(`Sent, but move to Processed failed: ${moveErr.message}`, '#F59E0B');
            setEmails(prev => prev.map(e =>
              e.id === email.id ? { ...e, send_status: 'sent' } : e
            ));
          }
        }
        return true;
      } else {
        showToast(`Send failed: ${data.error || 'Unknown error'}`, '#DC2626');
        return false;
      }
    } catch (err) {
      showToast(`Send error: ${err.message}`, '#DC2626');
      return false;
    }
  };

  const handleContextMenu = (e, email) => {
    setContextMenu({ x: e.clientX, y: e.clientY, emailId: email.id });
  };

  const handleAssign = (userName) => {
    if (!contextMenu) return;
    setEmails(prev => prev.map(em => em.id === contextMenu.emailId ? { ...em, assignedTo: userName } : em));
    if (selectedEmail?.id === contextMenu.emailId) {
      setSelectedEmail(prev => prev ? { ...prev, assignedTo: userName } : prev);
    }
  };

  // Watched folder path (set by FolderImportModal)
  const watchFolderRef = useRef('');
  const pollIntervalRef = useRef(null);

  const esRef = useRef(null);
  // Refs to collect final draft values inside async SSE closure
  const draftRef = useRef('');
  const toolCountRef = useRef(0);
  const toolsRef = useRef([]);

  // Background generation tracking
  const generatingEmailIdRef = useRef(null);
  const selectedEmailIdRef = useRef(null);

  const { pct1, pct2, containerRef, onMouseDown1, onMouseDown2, dragging } = useTriPanelDividers(30, 72);

  useEffect(() => { return () => { if (esRef.current) esRef.current.close(); }; }, []);

  // Clean up folder poll on unmount
  useEffect(() => {
    return () => { if (pollIntervalRef.current) clearInterval(pollIntervalRef.current); };
  }, []);

  // Delete selected email with the Delete key (skip if focus is inside an input/textarea)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== 'Delete') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || document.activeElement?.isContentEditable) return;
      if (!selectedEmail) return;
      if (esRef.current) esRef.current.close();
      setEmails(prev => prev.filter(em => em.id !== selectedEmail.id));
      setSelectedEmail(null);
      resetDraftState();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [selectedEmail]);

  const showToast = (message, color) => {
    setToast({ visible: true, message, color });
    setTimeout(() => setToast(t => ({ ...t, visible: false })), 3000);
  };

  const resetDraftState = () => {
    setProcessingState('idle');
    setToolCount(0);
    setDraft('');
    setReasoningSummary('');
    setDraftUsage({ tokensUsed: null, estimatedSpend: null, inputTokens: null, outputTokens: null });
    setTools([]);
    setManualMode(false);
    setAgentActivity([]);
    draftRef.current = '';
    toolCountRef.current = 0;
    toolsRef.current = [];
    agentActivityRef.current = [];
  };

  const handleManualResponse = () => {
    if (esRef.current) esRef.current.close();
    resetDraftState();
    setManualMode(true);
  };

  const handleSendManual = async (finalHtml, attachments = [], toField = '', ccField = '', subjectField = '') => {
    // If graph email, send via Graph API
    if (selectedEmail?.source === 'graph' && graphConnected && selectedEmail?.graph_id) {
      const sent = await handleGraphSend(selectedEmail, finalHtml, toField, ccField, subjectField || `Re: ${selectedEmail.subject}`);
      if (!sent) return;
    }
    // Append reply to thread and mark as processed
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const reply = {
      html: finalHtml, time: timeStr,
      attachments: attachments.length > 0 ? attachments : undefined,
      to: toField || selectedEmail?.sender || '',
      cc: ccField || '',
    };

    setEmails(prev => prev.map(e =>
      e.id === selectedEmail?.id
        ? { ...e, processed: true, replies: [...(e.replies || []), reply] }
        : e
    ));

    setSelectedEmail(prev => prev ? { ...prev, processed: true, replies: [...(prev.replies || []), reply] } : prev);

    if (selectedEmail) setDraftCache(prev => { const n = { ...prev }; delete n[selectedEmail.id]; return n; });
    resetDraftState();
    showToast('Manual reply sent & email moved to Processed');
  };

  // Build an email object from parsed file data
  const buildEmailFromParsed = (parsed) => ({
    id: Date.now() + Math.random(),
    sender: parsed.sender || 'Unknown',
    email: parsed.email || '',
    subject: parsed.subject || '(no subject)',
    time: parsed.date || 'Now',  // Use parsed date if available
    preview: (parsed.body || parsed.html_body || '').replace(/<[^>]+>/g, '').slice(0, 80),
    avatarText: (parsed.sender || 'U').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase(),
    htmlBody: parsed.html_body || '',
    attachments: parsed.attachments || [],
    unread: true,
    processed: false,
    flagged: false,
    replies: [],
    body: parsed.body || '',
    // Threading fields for conversation grouping
    message_id: parsed.message_id || '',
    thread_id: parsed.thread_id || '',
    in_reply_to: parsed.in_reply_to || '',
  });

  // Handle Outlook .msg / .eml drag-and-drop onto sidebar
  const handleEmailFileDrop = async (e) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (!file) return;
    const formData = new FormData();
    formData.append('file', file);
    try {
      const res = await fetch('/api/upload-email', { method: 'POST', body: formData });
      const data = await res.json();
      if (data.error) { showToast(data.error, C.error); return; }
      const newEmail = buildEmailFromParsed(data);
      setEmails(prev => [newEmail, ...prev]);
      handleSelectEmail(newEmail);
      showToast(`Imported: ${newEmail.subject}`);
    } catch (err) {
      showToast('Failed to import email file', C.error);
      console.error('File drop error:', err);
    }
  };

  // Handle folder import (called by FolderImportModal on success)
  const handleFolderImport = (parsedEmails, folderPath) => {
    watchFolderRef.current = folderPath;

    if (parsedEmails.length > 0) {
      const newEmails = parsedEmails.map(buildEmailFromParsed);
      setEmails(prev => [...newEmails, ...prev]);
      showToast(`Imported ${newEmails.length} email${newEmails.length === 1 ? '' : 's'} from folder`);
    } else {
      showToast('No new .msg/.eml files found in folder', C.warning);
    }

    // Start polling for new files every 10 seconds
    if (pollIntervalRef.current) clearInterval(pollIntervalRef.current);
    pollIntervalRef.current = setInterval(async () => {
      try {
        const res = await fetch('/api/watch-folder');
        const data = await res.json();
        if (data.emails && data.emails.length > 0) {
          const newEmails = data.emails.map(buildEmailFromParsed);
          setEmails(prev => [...newEmails, ...prev]);
          showToast(`${newEmails.length} new email${newEmails.length === 1 ? '' : 's'} from folder`);
        }
      } catch (err) {
        console.error('Folder poll error:', err);
      }
    }, 10000);
  };

  const handleSelectEmail = (email) => {
    // Do NOT close esRef — let SSE continue in background for the previous email

    // Mark as read
    setEmails(prev => prev.map(e => e.id === email.id ? { ...e, unread: false } : e));
    setSelectedEmail(email);
    selectedEmailIdRef.current = email.id;

    // Restore from cache, or pre-load graph auto-draft, or reset
    const cached = draftCache[email.id];
    if (cached) {
      setManualMode(false);
      setProcessingState(cached.processingState);
      setToolCount(cached.toolCount || 0);
      setDraft(cached.draft || '');
      setReasoningSummary(cached.reasoningSummary || '');
      setDraftUsage({
        tokensUsed: Number.isFinite(cached.tokensUsed) ? cached.tokensUsed : null,
        estimatedSpend: Number.isFinite(cached.estimatedSpend) ? cached.estimatedSpend : null,
        inputTokens: Number.isFinite(cached.inputTokens) ? cached.inputTokens : null,
        outputTokens: Number.isFinite(cached.outputTokens) ? cached.outputTokens : null,
      });
      setTools(cached.tools || []);
      setAgentActivity(cached.agentActivity || []);
      agentActivityRef.current = cached.agentActivity || [];
    } else if (email.source === 'graph' && email.draft_status === 'ready' && email.draft_content) {
      // Pre-load auto-generated draft from graph poller
      setManualMode(false);
      setProcessingState('ready');
      setDraft(email.draft_content);
      setReasoningSummary(email.draft_technical || '');
      setToolCount(0);
      setTools([]);
      setDraftUsage({
        tokensUsed: Number.isFinite(email.tokens_used) ? email.tokens_used : null,
        estimatedSpend: Number.isFinite(email.estimated_cost) ? email.estimated_cost : null,
        inputTokens: Number.isFinite(email.input_tokens) ? email.input_tokens : null,
        outputTokens: Number.isFinite(email.output_tokens) ? email.output_tokens : null,
      });
      setAgentActivity([]);
      agentActivityRef.current = [];
      // Cache it so switching away and back preserves the draft
      setDraftCache(prev => ({
        ...prev,
        [email.id]: {
          processingState: 'ready',
          draft: email.draft_content,
          reasoningSummary: email.draft_technical || '',
          tokensUsed: Number.isFinite(email.tokens_used) ? email.tokens_used : null,
          estimatedSpend: Number.isFinite(email.estimated_cost) ? email.estimated_cost : null,
          inputTokens: Number.isFinite(email.input_tokens) ? email.input_tokens : null,
          outputTokens: Number.isFinite(email.output_tokens) ? email.output_tokens : null,
          toolCount: 0,
          tools: [],
          agentActivity: [],
        },
      }));
    } else if (email.source === 'graph' && email.draft_status === 'generating') {
      // Show loading indicator while auto-draft is in progress
      setManualMode(false);
      setProcessingState('loading');
      setDraft('');
      setReasoningSummary('');
      setToolCount(0);
      setTools([]);
      setDraftUsage({ tokensUsed: null, estimatedSpend: null, inputTokens: null, outputTokens: null });
      setAgentActivity([]);
      agentActivityRef.current = [];
    } else {
      resetDraftState();
    }
  };

  const handleGenerate = async (email) => {
    if (esRef.current) esRef.current.close();
    resetDraftState();
    setProcessingState('loading');
    generatingEmailIdRef.current = email.id;
    selectedEmailIdRef.current = email.id;
    const activeSignatureHtml = users.find(u => u.name === currentUser)?.signature || '';
    const activeSignatureText = activeSignatureHtml
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    let jobId;
    try {
      const res = await fetch('/api/process-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
        },
        body: JSON.stringify({
          email_text: email.body || (email.htmlBody || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim(),
          sender: email.sender,
          subject: email.subject,
          replies: email.replies || [],
          model: selectedModel,
          current_user: currentUser,
          user_signature: activeSignatureText,
          user_signature_html: activeSignatureHtml,
        }),
      });
      const data = await res.json();
      jobId = data.job_id;
    } catch (err) {
      console.error('Failed to start job:', err);
      setProcessingState('idle');
      return;
    }

    const es = new EventSource(`/api/stream/${jobId}`);
    esRef.current = es;

    es.onmessage = (e) => {
      let evt;
      try { evt = JSON.parse(e.data); } catch { return; }
      if (evt.type === 'ping') return;

      const isSelectedEmail = selectedEmailIdRef.current === email.id;

      // Handle agent lifecycle events for Activity Panel
      if (evt.type === 'agent_start') {
        const newAgent = {
          id: ++agentIdCounter.current,
          name: evt.agent,
          status: 'running',
          startTime: new Date().toLocaleTimeString(),
          tools: [],
        };
        agentActivityRef.current = [...agentActivityRef.current, newAgent];
        if (isSelectedEmail) setAgentActivity([...agentActivityRef.current]);
      }
      if (evt.type === 'agent_complete') {
        agentActivityRef.current = agentActivityRef.current.map(a =>
          a.name === evt.agent && a.status === 'running'
            ? { ...a, status: 'complete', toolCount: evt.tool_count }
            : a
        );
        if (isSelectedEmail) setAgentActivity([...agentActivityRef.current]);
      }
      if (evt.type === 'agent_skipped') {
        const skippedAgent = {
          id: ++agentIdCounter.current,
          name: evt.agent,
          status: 'skipped',
          reason: evt.reason,
          startTime: new Date().toLocaleTimeString(),
          tools: [],
        };
        agentActivityRef.current = [...agentActivityRef.current, skippedAgent];
        if (isSelectedEmail) setAgentActivity([...agentActivityRef.current]);
      }
      if (evt.type === 'agent_handoff') {
        const handoffEntry = {
          id: ++agentIdCounter.current,
          type: 'handoff',
          fromAgent: evt.from_agent,
          toAgent: evt.to_agent,
          data: evt.data,
          time: new Date().toLocaleTimeString(),
        };
        agentActivityRef.current = [...agentActivityRef.current, handoffEntry];
        if (isSelectedEmail) setAgentActivity([...agentActivityRef.current]);
      }

      if (evt.type === 'tool_start' || evt.type === 'tool_end') {
        if (evt.type === 'tool_start') {
          toolCountRef.current += 1;
          if (isSelectedEmail) setToolCount(toolCountRef.current);

          const toolInfo = { name: evt.name, args: evt.args };
          toolsRef.current = [...toolsRef.current, toolInfo];
          if (isSelectedEmail) setTools([...toolsRef.current]);

          agentActivityRef.current = agentActivityRef.current.map(a =>
            a.status === 'running'
              ? { ...a, tools: [...a.tools, { name: evt.name, args: evt.args, status: 'running', startTime: new Date().toLocaleTimeString() }] }
              : a
          );
          if (isSelectedEmail) setAgentActivity([...agentActivityRef.current]);
        }
        if (evt.type === 'tool_end') {
          agentActivityRef.current = agentActivityRef.current.map(a =>
            a.status === 'running'
              ? {
                  ...a,
                  tools: a.tools.map((t, i) =>
                    i === a.tools.length - 1 && t.status === 'running'
                      ? { ...t, status: 'complete', result: evt.preview }
                      : t
                  )
                }
              : a
          );
          if (isSelectedEmail) setAgentActivity([...agentActivityRef.current]);
        }
        // Always update cache with in-progress data
        setDraftCache(prev => ({
          ...prev,
          [email.id]: {
            ...(prev[email.id] || {}),
            processingState: 'loading',
            toolCount: toolCountRef.current,
            tools: [...toolsRef.current],
            agentActivity: [...agentActivityRef.current],
          },
        }));
      }
      if (evt.type === 'draft_ready') {
        const tokensUsed = Number.isFinite(evt.tokens_used) ? evt.tokens_used : null;
        const estimatedSpend = Number.isFinite(evt.estimated_cost) ? evt.estimated_cost : null;
        const inputTokens = Number.isFinite(evt.input_tokens) ? evt.input_tokens : null;
        const outputTokens = Number.isFinite(evt.output_tokens) ? evt.output_tokens : null;
        let draftWithSignature = evt.content;
        if (activeSignatureHtml) {
          const withoutDefaultSignoff = (evt.content || '').replace(
            /\n?\s*(Kind regards,|Met vriendelijke groet,|Mit freundlichen Gr[üu]ßen,)\s*\n\s*Eurofins Customer Service\s*$/i,
            ''
          ).trim();
          draftWithSignature = `${withoutDefaultSignoff}\n\n${activeSignatureHtml}`;
        }
        draftRef.current = draftWithSignature;
        if (isSelectedEmail) {
          setDraft(draftWithSignature);
          setDraftUsage({ tokensUsed, estimatedSpend, inputTokens, outputTokens });
          setProcessingState('ready');
        }
        setDraftCache(prev => ({
          ...prev,
          [email.id]: {
            processingState: 'ready',
            toolCount: toolCountRef.current,
            draft: draftWithSignature,
            tokensUsed,
            estimatedSpend,
            inputTokens,
            outputTokens,
            tools: [...toolsRef.current],
            reasoningSummary: '',
            agentActivity: [...agentActivityRef.current],
          },
        }));
      }
      if (evt.type === 'reasoning_summary') {
        if (isSelectedEmail) setReasoningSummary(evt.summary);
        setDraftCache(prev => {
          const existing = prev[email.id] || {};
          return { ...prev, [email.id]: { ...existing, reasoningSummary: evt.summary } };
        });
      }
      if (evt.type === 'done' || evt.type === 'error') {
        es.close();
        generatingEmailIdRef.current = null;
        if (evt.type === 'error') {
          console.error('Agent error:', evt.message);
          if (isSelectedEmail) setProcessingState('idle');
        }
      }
    };
    es.onerror = () => { es.close(); generatingEmailIdRef.current = null; };
  };

  const handleSend = async (finalHtml, feedbackNote, attachments = [], toField = '', ccField = '', subjectField = '') => {
    // If this is a graph-sourced email and we have Graph connectivity, send via Graph API
    if (selectedEmail?.source === 'graph' && graphConnected && selectedEmail?.graph_id) {
      const sent = await handleGraphSend(selectedEmail, finalHtml, toField, ccField, subjectField || `Re: ${selectedEmail.subject}`);
      if (!sent) return; // send failed, don't mark as processed
    }

    try {
      await fetch('/api/feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
        },
        body: JSON.stringify({
          email_id: selectedEmail?.id,
          model_used: selectedModel,
          rating: null,
          final_text: finalHtml,
          feedback_note: feedbackNote || '',
        }),
      });
    } catch (err) { console.error('Send feedback error:', err); }

    // Append reply to thread and mark as processed
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const reply = {
      html: finalHtml, time: timeStr,
      attachments: attachments.length > 0 ? attachments : undefined,
      to: toField || selectedEmail?.sender || '',
      cc: ccField || '',
    };

    setEmails(prev => prev.map(e =>
      e.id === selectedEmail?.id
        ? { ...e, processed: true, replies: [...(e.replies || []), reply] }
        : e
    ));

    // Stay on the email so the user sees the thread
    setSelectedEmail(prev => prev ? { ...prev, processed: true, replies: [...(prev.replies || []), reply] } : prev);

    // Remove from draft cache (reply was sent)
    if (selectedEmail) setDraftCache(prev => { const n = { ...prev }; delete n[selectedEmail.id]; return n; });
    resetDraftState();
    showToast('Reply sent & email moved to Processed');
  };

  const handleForward = () => {
    setShowForward(true);
  };

  const handleForwardSend = async (forwardTo, forwardCc, forwardMessage, forwardAttachments, moveToProcessed) => {
    // Log the forward on the backend
    try {
      await fetch('/api/forward-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
        },
        body: JSON.stringify({
          email_id: selectedEmail?.id,
          to: forwardTo,
          reason: 'Forwarded by CS agent',
          notes: forwardMessage,
        }),
      });
    } catch (err) { console.error('Forward error:', err); }

    // Append a "forwarded" note to the thread
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const fwdNote = {
      html: `<em style="color:${C.textSecondary}">Forwarded to <strong>${forwardTo}</strong>${forwardCc ? ` (CC: ${forwardCc})` : ''}</em>${forwardMessage ? `<br/><br/>${forwardMessage.replace(/\n/g, '<br/>')}` : ''}`,
      time: timeStr,
      attachments: forwardAttachments && forwardAttachments.length > 0 ? forwardAttachments : undefined,
      to: forwardTo,
      cc: forwardCc,
      isForward: true,
    };

    setEmails(prev => prev.map(e =>
      e.id === selectedEmail?.id
        ? { ...e, replies: [...(e.replies || []), fwdNote], ...(moveToProcessed ? { processed: true } : {}) }
        : e
    ));
    setSelectedEmail(prev => prev ? { ...prev, replies: [...(prev.replies || []), fwdNote], ...(moveToProcessed ? { processed: true } : {}) } : prev);
    setShowForward(false);
    showToast(moveToProcessed ? `Email forwarded to ${forwardTo} & moved to Processed` : `Email forwarded to ${forwardTo}`);
  };

  const handleFlag = async () => {
    if (!selectedEmail) return;
    // Log the flag/forward on the backend
    try {
      await fetch('/api/forward-email', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {}),
        },
        body: JSON.stringify({
          email_id: selectedEmail.id,
          to: '',
          reason: 'Flagged — not a correct question for agent',
          notes: '',
        }),
      });
    } catch (err) { console.error('Flag error:', err); }

    if (esRef.current) esRef.current.close();
    setEmails(prev => prev.map(e =>
      e.id === selectedEmail.id ? { ...e, flagged: true } : e
    ));
    setSelectedEmail(prev => prev ? { ...prev, flagged: true } : prev);
    setActiveTab('Flagged');
    showToast('Email flagged & moved to Flagged', C.warning);
  };

  const handleCompose = (emailData) => {
    const composed = {
      id: Date.now(), sender: emailData.sender, email: '',
      subject: emailData.subject,
      preview: emailData.body.substring(0, 80) + '…',
      time: 'Now', avatarText: emailData.sender.split(' ').map(w => w[0]).join('').substring(0, 2).toUpperCase(),
      unread: true, processed: false, flagged: false, replies: [], body: emailData.body,
    };
    setEmails(prev => [composed, ...prev]);
    setSelectedEmail(composed);
    resetDraftState();
  };

  const isProcessing = processingState === 'loading';
  const htmlDraft = draft ? markdownToHtml(draft) : '';

  return (
    <div style={S.body}>
      <Header
        authUser={authUser}
        onOpenSettings={() => setShowSettings(true)}
        onLogout={onLogout}
        onBackToDashboard={onBackToDashboard}
      />

      <div style={S.mainOuter}>
        <Sidebar
          emails={emails} selectedId={selectedEmail?.id}
          onSelect={handleSelectEmail} onCompose={() => setShowCompose(true)}
          onOpenFolder={() => setShowFolderImport(true)}
          onFileDrop={handleEmailFileDrop}
          searchQuery={searchQuery} setSearchQuery={setSearchQuery}
          activeTab={activeTab} setActiveTab={setActiveTab}
          onContextMenu={handleContextMenu} users={users} currentUser={currentUser}
          graphConnected={graphConnected} graphSyncing={graphSyncing}
          onSyncMailbox={syncGraphInbox}
        />

        {/* Resizable 3-column layout: email | draft | info panel */}
        <div ref={containerRef} style={S.resizableContainer}>
          <CenterPanel
            email={selectedEmail} onGenerate={handleGenerate}
            processing={isProcessing} onFlag={handleFlag}
            onForward={handleForward}
            onManualResponse={handleManualResponse}
            manualMode={manualMode}
            width={selectedEmail?.processed && !manualMode ? '100%' : `${pct1}%`}
            emailId={selectedEmail?.id}
            agentActivity={agentActivity}
            selectedModel={selectedModel}
            setSelectedModel={setSelectedModel}
            availableModels={availableModels}
          />

          {/* Hide draft panels entirely for processed emails (unless in manual mode) */}
          {selectedEmail?.processed && !manualMode ? null : manualMode ? (
            /* Manual response: single compose panel filling remaining width */
            <React.Fragment>
              <div
                style={dragging === 1 ? S.dividerHovered : S.divider}
                onMouseDown={onMouseDown1}
              />
              <ManualComposePanel
                width={`${100 - pct1}%`}
                emailSender={selectedEmail?.email || selectedEmail?.sender}
                emailSubject={selectedEmail?.subject}
                onSend={handleSendManual}
                onCancel={() => setManualMode(false)}
                quickAttachments={quickAttachments}
              />
            </React.Fragment>
          ) : (
            /* AI draft mode: single draft panel + info panel */
            <React.Fragment>
              <div
                style={dragging === 1 ? S.dividerHovered : S.divider}
                onMouseDown={onMouseDown1}
              />
              <EditableDraftPanel
                label={selectedEmail?.source === 'graph' && selectedEmail?.draft_status === 'ready' && !draftCache[selectedEmail?.id]?.userGenerated ? `Draft — Auto (${autoDraftModel || 'Model B'})` : `Draft — ${selectedModel}`}
                labelColor={C.accent}
                tokensUsed={draftUsage.tokensUsed}
                estimatedSpend={draftUsage.estimatedSpend}
                htmlContent={htmlDraft}
                onSend={handleSend}
                tools={tools}
                reasoningSummary={reasoningSummary}
                processingState={processingState}
                toolCount={toolCount}
                width={`${pct2 - pct1}%`}
                emailSender={selectedEmail?.email || selectedEmail?.sender}
                emailSubject={selectedEmail?.subject}
                emailId={selectedEmail?.id}
                quickAttachments={quickAttachments}
              />
              <div
                style={dragging === 2 ? S.dividerHovered : S.divider}
                onMouseDown={onMouseDown2}
              />
              <InfoPanel
                width={`${100 - pct2}%`}
                email={selectedEmail}
                quickOverviewDocs={quickOverviewDocs}
              />
            </React.Fragment>
          )}
        </div>
      </div>

      <Toast visible={toast.visible} message={toast.message} color={toast.color} />

      {showCompose && <ComposeModal onClose={() => setShowCompose(false)} onSubmit={handleCompose} />}
      {showFolderImport && <FolderImportModal onClose={() => setShowFolderImport(false)} onImport={handleFolderImport} />}
      {showForward && selectedEmail && (
        <ForwardModal
          email={selectedEmail}
          onClose={() => setShowForward(false)}
          onSend={handleForwardSend}
        />
      )}
      {showSettings && (
        <SettingsModal
          onClose={() => setShowSettings(false)}
          users={users} setUsers={setUsers}
          currentUser={currentUser}
          quickAttachments={quickAttachments} refreshQuickAttachments={fetchQuickAttachments}
          quickOverviewDocs={quickOverviewDocs} refreshQuickOverviewDocs={fetchQuickOverviewDocs}
          availableModels={availableModels}
          autoDraftModel={autoDraftModel}
          setAutoDraftModel={setAutoDraftModel}
        />
      )}
      {contextMenu && (
        <ContextMenu x={contextMenu.x} y={contextMenu.y} users={users}
          onAssign={handleAssign} onClose={() => setContextMenu(null)} />
      )}
    </div>
  );
};

// Bootstrap
const LoginPage = ({ onLogin, loadingSession }) => {

  const handleEntraLogin = () => {
    window.location.href = '/login';
  };

  return (
    <div style={{
      minHeight: '100vh',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      padding: '24px',
      background: 'linear-gradient(135deg, #003883 0%, #1e5ba3 25%, #e2eaf4 100%)',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif',
    }}>
      <div style={{
        width: '100%',
        maxWidth: '460px',
        background: '#fff',
        borderRadius: '10px',
        boxShadow: '0 20px 40px rgba(2, 23, 56, 0.2)',
        padding: '28px',
        display: 'grid',
        gap: '14px',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <img src="/static/eurofins%20logo.png" alt="Eurofins" style={{ height: '34px' }} />
          <div style={{ fontWeight: 700, fontSize: '16px', color: '#003883' }}>Eurofins ASM Agent</div>
        </div>
        <div style={{ fontSize: '24px', fontWeight: 600, color: '#111827' }}>Sign in to your account</div>
        <div style={{ fontSize: '13px', color: '#6B7280' }}>
          Sign in with your Eurofins Microsoft account to continue.
        </div>
        <button
          type="button"
          onClick={handleEntraLogin}
          disabled={loadingSession}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '10px',
            border: '1px solid #D1D5DB',
            borderRadius: '8px',
            padding: '11px 14px',
            background: '#fff',
            color: '#111827',
            fontSize: '14px',
            fontWeight: 600,
            cursor: loadingSession ? 'not-allowed' : 'pointer',
            opacity: loadingSession ? 0.6 : 1,
          }}
        >
          <svg width="20" height="20" viewBox="0 0 21 21"><rect x="1" y="1" width="9" height="9" fill="#F25022"/><rect x="11" y="1" width="9" height="9" fill="#7FBA00"/><rect x="1" y="11" width="9" height="9" fill="#00A4EF"/><rect x="11" y="11" width="9" height="9" fill="#FFB900"/></svg>
          {loadingSession ? 'Signing in...' : 'Sign in with Microsoft'}
        </button>
      </div>
    </div>
  );
};

const DashboardPage = ({ authUser, sessionToken, onOpenWorkspace, onLogout }) => {
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    const run = async () => {
      setLoading(true);
      try {
        const res = await fetch('/api/dashboard/summary', {
          headers: sessionToken ? { Authorization: `Bearer ${sessionToken}` } : {},
        });
        const data = await res.json();
        if (mounted) setSummary(data);
      } catch {
        if (mounted) {
          setSummary({
            stats: { tests_today: 24, success_rate: 94, avg_response_minutes: 42, feedback_entries: 0, workspace_runs: 3 },
            metrics: { positive: 0, negative: 0, neutral: 0 },
            feedback: [],
          });
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };
    run();
    return () => { mounted = false; };
  }, [sessionToken]);

  const stats = summary?.stats || {};
  const metrics = summary?.metrics || {};
  const feedback = summary?.feedback || [];

  return (
    <div style={{ minHeight: '100vh', background: '#F5F7FB', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif' }}>
      <div style={{ background: '#003883', color: '#fff', padding: '14px 22px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontWeight: 700 }}>
          <img src="/static/eurofins%20logo.png" alt="Eurofins" style={{ height: '30px' }} />
          ASM Test Capabilities Dashboard
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '12px' }}>
          <span>{authUser?.first_name} ({authUser?.email})</span>
          <button onClick={onLogout} style={{ border: 'none', borderRadius: '6px', padding: '6px 10px', background: 'rgba(255,255,255,0.2)', color: '#fff', cursor: 'pointer' }}>Sign out</button>
        </div>
      </div>

      <div style={{ padding: '20px', display: 'grid', gap: '16px', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
        <div style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6B7280' }}>Tests Processed Today</div>
          <div style={{ fontSize: '24px', fontWeight: 700, color: '#111827' }}>{stats.tests_today ?? 24}</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6B7280' }}>Success Rate</div>
          <div style={{ fontSize: '24px', fontWeight: 700, color: '#111827' }}>{stats.success_rate ?? 94}%</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6B7280' }}>Avg Response Time</div>
          <div style={{ fontSize: '24px', fontWeight: 700, color: '#111827' }}>{stats.avg_response_minutes ?? 42} min</div>
        </div>
        <div style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '16px' }}>
          <div style={{ fontSize: '12px', color: '#6B7280' }}>Feedback Database Entries</div>
          <div style={{ fontSize: '24px', fontWeight: 700, color: '#111827' }}>{stats.feedback_entries ?? 0}</div>
        </div>
      </div>

      <div style={{ padding: '0 20px 20px', display: 'grid', gap: '16px', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))' }}>
        <div style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
            <div style={{ fontSize: '16px', fontWeight: 700 }}>ASM Test Capabilities Agent</div>
            <span style={{ fontSize: '12px', color: '#166534', background: '#DCFCE7', borderRadius: '999px', padding: '4px 8px' }}>Online</span>
          </div>
          <div style={{ fontSize: '13px', color: '#4B5563', marginBottom: '14px' }}>
            Single operational agent workspace for processing customer emails, lab insights, and response generation.
          </div>
          <div style={{ display: 'flex', gap: '18px', marginBottom: '14px', fontSize: '13px' }}>
            <div><strong>{metrics.positive ?? 0}</strong> positive feedback</div>
            <div><strong>{metrics.negative ?? 0}</strong> negative feedback</div>
            <div><strong>{stats.workspace_runs ?? 3}</strong> workspace runs</div>
          </div>
          <button
            onClick={onOpenWorkspace}
            style={{ border: 'none', borderRadius: '8px', padding: '10px 14px', background: '#003883', color: '#fff', fontWeight: 600, cursor: 'pointer' }}
          >
            Open ASM Test Capabilities Agent
          </button>
        </div>

        <div style={{ background: '#fff', border: '1px solid #E5E7EB', borderRadius: '10px', padding: '18px' }}>
          <div style={{ fontSize: '16px', fontWeight: 700, marginBottom: '10px' }}>Feedback Database</div>
          {loading ? <div style={{ fontSize: '13px', color: '#6B7280' }}>Loading summary...</div> : null}
          {!loading && feedback.length === 0 ? <div style={{ fontSize: '13px', color: '#6B7280' }}>No feedback entries yet for this user.</div> : null}
          {!loading && feedback.length > 0 ? (
            <div style={{ display: 'grid', gap: '8px' }}>
              {feedback.map((item, idx) => (
                <div key={`${item.email_id}-${idx}`} style={{ border: '1px solid #E5E7EB', borderRadius: '8px', padding: '10px' }}>
                  <div style={{ fontSize: '12px', color: '#6B7280' }}>{item.time}</div>
                  <div style={{ fontSize: '13px', fontWeight: 600, color: '#111827' }}>Email #{item.email_id || 'n/a'} · {item.rating}</div>
                  <div style={{ fontSize: '12px', color: '#4B5563' }}>{item.note || 'No note provided.'}</div>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};

const App = () => {
  const [authState, setAuthState] = useState(null);
  const [loadingSession, setLoadingSession] = useState(true);
  const [view, setView] = useState('dashboard');

  const fetchUsers = async () => {
    try {
      const res = await fetch('/api/test-users');
      const data = await res.json();
      return data.users || [];
    } catch {
      return [];
    }
  };

  const applyLogin = async (loginPayload) => {
    const users = await fetchUsers();
    const next = {
      token: loginPayload.token,
      user: loginPayload.user,
      users: users.length > 0 ? users : [loginPayload.user],
    };
    sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({ token: next.token }));
    setAuthState(next);
    setView('dashboard');
  };

  const handleLogout = async () => {
    const token = authState?.token;
    try {
      await fetch('/api/logout', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
    } catch (e) {
      console.error('Logout failed:', e);
    }
    sessionStorage.removeItem(AUTH_SESSION_KEY);
    setAuthState(null);
    setView('dashboard');
  };

  useEffect(() => {
    document.body.style.margin = '0';
    document.body.style.padding = '0';
    document.documentElement.style.height = '100%';
    document.body.style.height = '100%';
  }, []);

  useEffect(() => {
    document.body.style.overflow = view === 'workspace' ? 'hidden' : 'auto';
  }, [view]);

  useEffect(() => {
    const bootstrap = async () => {
      // 1. Check for Entra redirect token in URL (from /getAToken callback)
      const params = new URLSearchParams(window.location.search);
      const entraToken = params.get('entra_token');
      if (entraToken) {
        const name = params.get('name') || 'User';
        const email = params.get('email') || '';
        const color = params.get('color') || '#3B82F6';
        // Clean the URL
        window.history.replaceState({}, '', '/');
        const users = await fetchUsers();
        const entraUser = { first_name: name, name, email, color, signature: '', entra: true };
        const next = { token: entraToken, user: entraUser, users: users.length > 0 ? users : [entraUser] };
        sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify({ token: next.token }));
        setAuthState(next);
        setView('dashboard');
        setLoadingSession(false);
        return;
      }

      // 2. Check for existing session in sessionStorage
      const raw = sessionStorage.getItem(AUTH_SESSION_KEY);
      if (!raw) {
        setLoadingSession(false);
        return;
      }

      try {
        const parsed = JSON.parse(raw);
        const token = parsed?.token;
        if (!token) throw new Error('Invalid session token');

        const [sessionRes, users] = await Promise.all([
          fetch('/api/session', { headers: { Authorization: `Bearer ${token}` } }),
          fetchUsers(),
        ]);

        if (!sessionRes.ok) throw new Error('Session expired');
        const sessionData = await sessionRes.json();
        setAuthState({ token, user: sessionData.user, users: users.length > 0 ? users : [sessionData.user] });
      } catch {
        sessionStorage.removeItem(AUTH_SESSION_KEY);
        setAuthState(null);
      } finally {
        setLoadingSession(false);
      }
    };

    bootstrap();
  }, []);

  if (!authState) {
    return <LoginPage onLogin={applyLogin} loadingSession={loadingSession} />;
  }

  if (view === 'workspace') {
    return (
      <WorkspacePage
        authUser={authState.user}
        allUsers={authState.users}
        onLogout={handleLogout}
        onBackToDashboard={() => setView('dashboard')}
        sessionToken={authState.token}
      />
    );
  }

  return (
    <DashboardPage
      authUser={authState.user}
      sessionToken={authState.token}
      onOpenWorkspace={() => setView('workspace')}
      onLogout={handleLogout}
    />
  );
};

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(<App />);
