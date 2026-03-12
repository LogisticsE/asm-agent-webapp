"""
EmailAgent Tools

This module contains tools for the EmailAgent which is responsible for:
- Retrieving conversation history from database
- Providing context for email formatting based on previous interactions
"""

import os
import json
import pymssql
from dotenv import load_dotenv
from LabDataAgent.LabDataAgent.model_clients import AZURE_MODEL_4, create_completion

# Load environment variables
load_dotenv("../azure.env")


def get_conversation_history(conversation_id: str) -> dict:
    """
    Retrieve previous conversation history from database for email context.

    PURPOSE:
    - Get ALL previous messages in an email thread (by conversation_id)
    - Build conversation context showing customer questions and staff responses
    - Provide EmailAgent with full thread history for contextual email formatting

    Args:
        conversation_id: Thread ID to retrieve conversation history

    Returns:
        dict with:
        - conversation_id: The thread ID queried
        - messages: List of all messages in thread (chronological order)
        - message_count: Number of messages in thread
        - conversation_context: Formatted context string for email formatting
    """
    # Log query start
    print(f"[EmailAgent] Querying database for conversation_id: {conversation_id}")

    try:
        # Connect to Azure SQL (credentials from azure.env)
        conn = pymssql.connect(
            server=os.getenv("AZURE_SQL_SERVER"),
            user=os.getenv("AZURE_SQL_USER"),
            password=os.getenv("AZURE_SQL_PASSWORD"),
            database=os.getenv("AZURE_SQL_DATABASE")
        )
        cursor = conn.cursor(as_dict=True)

        # Query ALL messages in this conversation thread
        query = """
        SELECT
            from_name,
            from_email,
            subject,
            body_text,
            date_time
        FROM email_conversation_history
        WHERE conversation_id = %s
        ORDER BY date_time ASC
        """

        cursor.execute(query, (conversation_id,))
        messages = cursor.fetchall()

        cursor.close()
        conn.close()

        if not messages:
            print(f"[EmailAgent] No messages found for conversation_id: {conversation_id}")
            return {
                "conversation_id": conversation_id,
                "messages": [],
                "message_count": 0,
                "conversation_context": "No previous conversation found. This is a new thread."
            }

        # Log success
        print(f"[EmailAgent] Successfully loaded {len(messages)} messages from thread {conversation_id}")
        for i, msg in enumerate(messages, 1):
            print(f"  Message {i}: {msg['from_name']} ({msg['date_time']})")

        # Return raw messages - let LLM understand the flow from datetime and content
        return {
            "conversation_id": conversation_id,
            "messages": messages,
            "message_count": len(messages)
        }

    except Exception as e:
        # Return helpful message instead of error - EmailAgent can still work
        return {
            "conversation_id": conversation_id,
            "messages": [],
            "message_count": 0,
            "conversation_context": f"Could not retrieve conversation history for this thread. Reason: {str(e)}. Proceeding with new email format.",
            "error": f"Database error: {str(e)}"
        }


# =============================
# LEGACY HELPER FUNCTION
# =============================
# Note: This function is NOT exposed to LLM as a tool (not in tools_schema.py).
# It's kept here as a utility function for potential future use or direct calls.

def format_as_email(technical_answer: str, user_question: str, conversation_id: str = None) -> str:
    """
    Format technical answer as professional email (single GPT call).

    NOTE: This is a legacy helper function, NOT an LLM tool.
    It can be called directly from code if needed.

    Args:
        technical_answer: Technical response from LabDataAgent
        user_question: Original question for context
        conversation_id: Optional thread ID to include conversation history

    Returns:
        Formatted email string
    """
    # Get conversation history if conversation_id provided
    conversation_context = ""
    if conversation_id:
        try:
            history = get_conversation_history(conversation_id)
            if history.get("message_count", 0) > 0:
                conversation_context = f"\n\nPREVIOUS CONVERSATION IN THIS THREAD ({history['message_count']} messages):\n"
                conversation_context += json.dumps(history['messages'], indent=2, default=str)
            elif history.get("error"):
                conversation_context = f"\n\nNOTE: {history.get('conversation_context', 'Could not fetch conversation history.')}"
        except Exception as e:
            conversation_context = f"\n\nNOTE: Could not retrieve conversation history. Proceeding with standard email format."

    prompt = f"""Format as professional Eurofins customer service email.

Current Question: {user_question}
Technical Answer: {technical_answer}{conversation_context}

Instructions:
1. LEARN FROM PREVIOUS CONVERSATION (if provided):
   - Analyze the conversation flow (chronological order by date_time)
   - Identify who is CUSTOMER and who is STAFF (from email addresses, names, message content)
   - Observe how staff responded in previous messages (tone, structure, formality)
   - Notice the email format staff used (greeting style, body structure, sign-off)
   - Understand the conversation context and what was discussed before
   - Identify the customer's communication style and preferences

2. FORMAT THE EMAIL:
   - Detect and MATCH the language from the Technical Answer
   - If Technical Answer is in English -> Write entire email in English
   - If Technical Answer is in Dutch -> Write entire email in Dutch
   - Use appropriate greeting matching staff's previous style (if history available)
   - If this is a follow-up in an existing thread, acknowledge previous discussion naturally
   - Keep ALL technical details but make concise and focused on key information
   - Match the tone and formality level from previous staff responses (if available)
   - Remove unnecessary explanations
   - Add professional sign-off matching the language and previous staff style

3. IMPORTANT:
   - Previous conversation shows you HOW staff communicates with THIS customer
   - Match that communication style, tone, and format
   - If no previous conversation, use standard professional format

Return ONLY the formatted email."""

    response = create_completion(
        model=AZURE_MODEL_4,
        messages=[{"role": "user", "content": prompt}],
        temperature=0.3,
        max_tokens=2048,
    )

    return response.text
