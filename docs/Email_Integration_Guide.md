# Email Integration Guide
## Eurofins AI Agent

---

## What Was The Issue?

**BEFORE:** Each email was standalone - no conversation history tracking.

```javascript
{
  sender: 'Jan de Vries',
  subject: 'PFAS question',
  body: 'Email content...',
  replies: [],  // ❌ ALWAYS EMPTY - EmailAgent had no context!
}
```

**Problem:** EmailAgent couldn't see previous messages, so it couldn't:
- Learn staff's communication style
- Know what was already discussed
- Continue the conversation naturally

---

## What We Improved

**AFTER:** Full conversation tracking with email metadata.

```javascript
{
  // Standard fields
  sender: 'Jan de Vries',
  subject: 'RE: PFAS question',
  body: 'Current customer question...',

  // NEW: Threading metadata (auto-extracted from uploaded emails)
  message_id: 'msg-003@domain.com',
  thread_id: 'thread-001',
  in_reply_to: 'msg-002@domain.com',
  date: '2024-01-15 14:15',

  // NEW: Conversation history
  replies: [
    { sender: 'Jan de Vries', body: 'Original question...', time: '10:42' },
    { sender: 'Eurofins Support', body: 'Staff reply...', time: '11:30' }
  ]
}
```

**Now:** EmailAgent sees full conversation and matches staff tone.

---

## Metadata Extracted from Email Files

When you upload `.msg` or `.eml` files, we now extract:

| Field | Source (.msg) | Source (.eml) | Purpose |
|-------|---------------|---------------|---------|
| `message_id` | `messageId` | `Message-ID` header | Unique email identifier |
| `thread_id` | `threadIndex` | `References` header | Groups conversations |
| `in_reply_to` | `inReplyTo` | `In-Reply-To` header | Links to parent email |
| `date` | `date` | `Date` header | Timestamp for sorting |

---

## Future: Real-Time Email Fetching

Currently: Upload `.msg`/`.eml` files manually or via folder watch.

**Future options to fetch emails live:**

| Method | Description |
|--------|-------------|
| **Microsoft Graph API** | Direct Outlook integration - fetch inbox in real-time |
| **Folder Watch** | Already works - drop files in watched folder |
| **Webhooks** | Push notifications when new emails arrive |

**No code changes needed** - same data structure works for all methods.

---

*The system is ready for Outlook integration when needed.*
