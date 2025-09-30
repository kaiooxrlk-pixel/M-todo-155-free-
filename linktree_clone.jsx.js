/*
Linktree-like single-file React component
Save as: LinkTreeApp.jsx

This updated version fixes a runtime error that can happen when the Clipboard API is blocked
by a permissions policy (e.g. sandboxed iframe). Instead of assuming navigator.clipboard.writeText
will always succeed, this file:

- Calls navigator.clipboard.writeText directly inside the button click handler (so it stays
  within a user gesture) and handles promise rejections.
- Falls back to the legacy textarea+document.execCommand('copy') approach when the
  Clipboard API is unavailable or rejected.
- If both programmatic approaches fail, opens a small modal with the URL pre-selected so the
  user can copy it manually (and provides a second clickable "Copiar" button inside the modal
  which will attempt the clipboard API again from a fresh user gesture).

How to use:
1) Create a React app (Vite or CRA).
2) Install Tailwind CSS and configure according to Tailwind docs (this component uses Tailwind classes).
3) Drop this file into src/ and import it from App.jsx: `import LinkTreeApp from './LinkTreeApp'` then render <LinkTreeApp />.

Notes:
- The fix ensures `navigator.clipboard.writeText` is invoked directly from a click handler so the
  browser preserves the user gesture. It still gracefully handles failures and provides a manual fallback.
- For automated tests you'd mock navigator.clipboard or the DOM methods.
*/

import React, { useEffect, useRef, useState } from 'react';

const DEFAULT_DATA = {
  profile: {
    name: 'Seu Nome',
    handle: 'seu-handle',
    bio: 'Uma bio curta. Link na bio! ✨',
    avatar:
      'https://images.unsplash.com/photo-1544005313-94ddf0286df2?q=80&w=400&auto=format&fit=crop&crop=faces',
  },
  links: [
    { id: 1, title: 'Meu site', url: 'https://example.com', subtitle: 'Portfólio' },
    { id: 2, title: 'YouTube', url: 'https://youtube.com', subtitle: 'Vídeos' },
    { id: 3, title: 'Contato', url: 'mailto:seu@email.com', subtitle: '' },
  ],
  settings: {
    theme: 'soft', // 'soft' | 'compact'
  },
};

function uid() {
  return Math.floor(Math.random() * 1000000000);
}

// Attempt to copy using the legacy textarea + execCommand fallback.
// Returns true when it appears successful, false otherwise.
function fallbackCopyTextToClipboard(text) {
  try {
    const textArea = document.createElement('textarea');
    // Place textarea off-screen
    textArea.style.position = 'fixed';
    textArea.style.left = '-9999px';
    textArea.style.top = '0';
    textArea.setAttribute('readonly', '');
    textArea.value = text;
    document.body.appendChild(textArea);

    textArea.select();
    textArea.setSelectionRange(0, text.length);

    const successful = document.execCommand('copy');
    document.body.removeChild(textArea);
    return !!successful;
  } catch (err) {
    console.warn('fallbackCopyTextToClipboard failed', err);
    return false;
  }
}

// Export small helpers for test harnesses (if you write unit tests, mock document/navigator accordingly)
export { uid, fallbackCopyTextToClipboard };

export default function LinkTreeApp() {
  const [data, setData] = useState(DEFAULT_DATA);
  const [editingLink, setEditingLink] = useState(null);
  const [showEditor, setShowEditor] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showManualCopy, setShowManualCopy] = useState(false);
  const [manualCopyUrl, setManualCopyUrl] = useState('');

  const manualInputRef = useRef(null);

  // load from localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem('linktree_clone_v1');
      if (raw) setData(JSON.parse(raw));
    } catch (e) {
      console.warn('Falha ao carregar localStorage', e);
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('linktree_clone_v1', JSON.stringify(data));
    } catch (e) {
      console.warn('Falha ao salvar localStorage', e);
    }
  }, [data]);

  function addLink() {
    const newLink = { id: uid(), title: 'Novo link', url: 'https://', subtitle: '' };
    setData((prev) => ({ ...prev, links: [...prev.links, newLink] }));
    setEditingLink(newLink);
    setShowEditor(true);
  }

  function saveLink(link) {
    setData((prev) => ({ ...prev, links: prev.links.map((l) => (l.id === link.id ? link : l)) }));
    setShowEditor(false);
    setEditingLink(null);
  }

  function removeLink(id) {
    // Keep confirm for now; it's a user gesture
    if (!confirm('Remover este link?')) return;
    setData((prev) => ({ ...prev, links: prev.links.filter((l) => l.id !== id) }));
  }

  function updateProfile(partial) {
    setData((prev) => ({ ...prev, profile: { ...prev.profile, ...partial } }));
  }

  function toggleTheme() {
    setData((prev) => ({ ...prev, settings: { ...prev.settings, theme: prev.settings.theme === 'soft' ? 'compact' : 'soft' } }));
  }

  // IMPORTANT: keep navigator.clipboard.writeText invocation directly inside this click handler
  // (do not `await` before calling it) so the browser preserves the user gesture.
  function copyProfileUrl() {
    const url = window.location.href.split('#')[0];

    // If clipboard API is available, invoke it directly from the click handler (user gesture preserved)
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      navigator.clipboard
        .writeText(url)
        .then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        })
        .catch((err) => {
          // Could be NotAllowedError or other permission issue — try the fallback.
          console.warn('navigator.clipboard.writeText failed:', err);
          const ok = fallbackCopyTextToClipboard(url);
          if (ok) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          } else {
            // Both programmatic approaches failed — show modal for manual copy.
            setManualCopyUrl(url);
            setShowManualCopy(true);
          }
        });
      return;
    }

    // If no clipboard API, try legacy approach
    const ok = fallbackCopyTextToClipboard(url);
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } else {
      setManualCopyUrl(url);
      setShowManualCopy(true);
    }
  }

  function closeManualCopyModal() {
    setShowManualCopy(false);
    setManualCopyUrl('');
  }

  // This is called from the modal's "Copiar" button — it is also a user gesture.
  function manualCopyTryAgain() {
    const url = manualCopyUrl || window.location.href.split('#')[0];
    if (navigator.clipboard && typeof navigator