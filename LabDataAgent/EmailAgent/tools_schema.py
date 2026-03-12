"""
EmailAgent Tool Schemas

Defines the function schemas for EmailAgent tools.
EmailAgent uses tools to retrieve conversation history, then formats emails directly.
"""

TOOLS = [
    {
        "type": "function",
        "function": {
            "name": "get_conversation_history",
            "description": """Retrieve previous conversation history from database for this email thread.

PURPOSE:
- Get ALL previous messages in an email thread (by conversation_id)
- Understand conversation context and what was discussed before
- Learn how staff communicated with this customer previously
- Format email that acknowledges and continues the conversation naturally

WHAT YOU GET:
- List of all messages in the thread (chronological order by date_time)
- Each message includes: from_name, from_email, subject, body_text, date_time
- Raw data - YOU determine who is customer vs staff from context

HOW TO USE:
1. Analyze the message flow (sorted by date_time)
2. Identify customer vs staff from email addresses and content
3. Observe staff's communication style (tone, format, greeting, sign-off)
4. Understand what was discussed in previous messages
5. Format current email to continue the conversation naturally

WHEN TO CALL:
- When conversation_id is provided (this is a follow-up in existing thread)
- To personalize response based on previous interactions
- To acknowledge earlier questions or discussions

Args:
    conversation_id (required): Thread ID to retrieve conversation history

Returns:
- conversation_id: The thread ID queried
- messages: List of all messages (from_name, from_email, subject, body_text, date_time)
- message_count: Number of messages in thread""",
            "parameters": {
                "type": "object",
                "properties": {
                    "conversation_id": {
                        "type": "string",
                        "description": "Thread ID to retrieve all previous messages in this email conversation"
                    }
                },
                "required": ["conversation_id"]
            }
        }
    }
]
