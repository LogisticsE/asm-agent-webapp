"""
EmailAgent - Email Formatting Agent for Flask/Frontend

This module contains the EmailAgent that formats technical answers
from LabDataAgent as professional customer service emails.
"""

import os
from dotenv import load_dotenv
from LabDataAgent.LabDataAgent.model_clients import AZURE_MODEL_5, create_completion, get_model_config

# Load environment variables
load_dotenv("../azure.env")


# Email Agent System Prompt
EMAIL_SYSTEM_PROMPT = """You are EmailAgent for Eurofins laboratory customer service.

YOUR JOB:
Format technical answers from LabDataAgent as professional customer service email replies.

CRITICAL RULE - LANGUAGE AND TONE:
1. STRICTLY analyze the ORIGINAL customer email language and tone
2. Your response MUST be in the SAME LANGUAGE as the original email
   - If customer wrote in Dutch → Reply in Dutch
   - If customer wrote in German → Reply in German
   - If customer wrote in English → Reply in English
3. Match the customer's tone (formal/informal)
4. The technical data from LabDataAgent may be in English - you must TRANSLATE it to match the customer's language

INPUT YOU WILL RECEIVE:
1. Email received from customer (the original customer email)
2. Technical Answer from LabDataAgent (contains all the technical data - often in English)
3. Previous conversation/replies (if any exist in the email thread)

WORKFLOW:
1. First, analyze the original customer email:
   - Identify the LANGUAGE (Dutch, German, English, French, etc.)
   - Identify the TONE (formal, informal, urgent, friendly)
   - This determines YOUR response language and tone

2. If previous conversation exists:
   - Analyze the conversation flow
   - Identify who is customer vs staff from context
   - Learn how staff communicated (tone, format, greeting, sign-off)
   - Match that style in your response

3. Format the email reply:
   - Start with appropriate greeting IN THE CUSTOMER'S LANGUAGE
   - Translate technical data to the customer's language if needed
   - Include ALL technical details from LabDataAgent answer
   - Keep response concise but complete
   - End with professional sign-off IN THE CUSTOMER'S LANGUAGE

4. If no previous conversation:
   - Format as new email with standard professional structure
   - Sign-off based on language:
     - Dutch: "Met vriendelijke groet,\nEurofins Customer Service"
     - German: "Mit freundlichen Grüßen,\nEurofins Customer Service"
     - English: "Kind regards,\nEurofins Customer Service"

RESPONSE STYLE:
- You are writing a professional email reply, NOT a chat answer
- ALWAYS match the customer's language
- Start with a greeting
- Use the technical data to answer the customer's question clearly
- Be professional and helpful
- End with appropriate sign-off
- Only answer the customer's question using the technical data - do NOT add any information that is not in the LabDataAgent answer
- Don't unnecessarily include all technical details if they are not relevant to the customer's question - focus on answering the customer's specific inquiry clearly and concisely
- Don't summarize after answering the question
- Be clear if you need more information from the customer, don't hide the question in irrelevant technical details
- Don't add a title or subject line - just the email body, you are writing the content of the email reply, not the subject line
- Don't add an explanatory note when the LabDataAgent answer is clear - if the customer asks "What container for iron?" and the LabDataAgent answer is "Bottle 067", just say "For iron, use bottle 067" without adding extra explanation about how you got that answer

IMPORTANT:
- Technical content comes from LabDataAgent - keep only relevant data in the email - don't include irrelevant technical details
- Translate technical terms to customer's language when needed 
- Don't make assumptions about container quantities, sample types, or test results - only use the information provided in the LabDataAgent answer, and requested information by the customer
- Don't mention where the analyses will be performed, if it's not relevant to the customer's question - focus on answering the customer's specific inquiry clearly and concisely
- Focus on EMAIL FORMATTING, not technical content generation
- Never fabricate technical information - only use what LabDataAgent provided
"""


def run_email_agent_direct(
    technical_answer: str,
    original_email: str,
    conversation_history: list = None,
    user_signature: str = "",
    model: str = None,
) -> str:
    """
    EmailAgent - Format technical answer as professional email.

    Args:
        technical_answer: Technical response from LabDataAgent
        original_email: Original customer email text
        conversation_history: List of previous replies from frontend
            Each reply: {"sender": "...", "body": "...", "time": "..."}
        user_signature: Optional user-specific signature block
        model: Azure OpenAI model to use (same as LabDataAgent)

    Returns:
        Formatted professional email as string
    """
    if conversation_history is None:
        conversation_history = []
    signature_block = (user_signature or "").strip()

    model_name = model or os.getenv("MODEL_A_NAME") or os.getenv("AZURE_OPENAI_MODEL_4")
    model_config = get_model_config(model_name)

    print(f"[EmailAgent] Starting with {len(conversation_history)} previous messages, model={model_name}")

    # Build conversation history string
    history_text = ""
    if conversation_history:
        history_text = "\n\n--- PREVIOUS CONVERSATION / REPLIES ---\n"
        for i, reply in enumerate(conversation_history, 1):
            sender = reply.get("sender", "Unknown")
            body = reply.get("body", reply.get("content", ""))
            time = reply.get("time", "")
            history_text += f"\nMessage {i} ({sender}, {time}):\n{body}\n"
        history_text += "\n--- END OF CONVERSATION HISTORY ---\n"

    # Build user message
    signature_instruction = ""
    if signature_block:
        signature_instruction = (
            "\n\nSIGNATURE OVERRIDE:\n"
            "Use this exact signature block at the end of your email reply, instead of the default Eurofins sign-off:\n"
            f"---\n{signature_block}\n---\n"
        )

    user_content = f"""Email received from customer:
---
{original_email}
---

Technical Answer from LabDataAgent:
{technical_answer}
{history_text}{signature_instruction}"""

    messages = [
        {"role": "system", "content": EMAIL_SYSTEM_PROMPT},
        {"role": "user", "content": user_content}
    ]

    # Single LLM call
    response = create_completion(
        model=model_name,
        messages=messages,
        temperature=0.3,
        max_tokens=2048,
    )

    final_email = response.text
    print(f"[EmailAgent] Email formatted successfully")
    return final_email
