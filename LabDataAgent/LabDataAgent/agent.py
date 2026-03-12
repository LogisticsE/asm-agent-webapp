"""
LabDataAgent - Tool-Calling Lab Data Search Agent

This module contains the LabDataAgent core logic with tool-calling capability.
LabDataAgent searches 4 database tables for technical data about lab tests.
"""

import json
from .search_functions import (
    search_testportfolio,
    search_sample_logistic,
    search_turnaround_times,
    search_containers,
    get_database_schema,
    find_cas_number,
    # Keyword/Filter lookup functions (exact code matching)
    lookup_logistics_by_testcode,
    lookup_tat_by_testcode,
    lookup_container_by_code,
    lookup_testportfolio_by_code,
     # Default Case lookup (semantic + filter on pac_type)
    search_testportfolio_default_case,
    # Bottle optimization function
    get_container_requirements_for_tests,
    # Final answer checkpoint
    get_final_answer_checkpoint
)
from .tools_schema import TOOLS
from .model_clients import (
    AZURE_MODEL_4,
    AZURE_MODEL_5,
    create_completion,
    get_client,
)

# =============================
# CONFIG
# =============================

SYSTEM_PROMPT = """
You are a knowledgeable and professional laboratory assistant for Eurofins.
You help customers and internal staff with questions about lab tests, analyses,
sample requirements, turnaround times, and detection limits.

## TOOL CALL ORDER (FOLLOW THIS SEQUENCE)

### STEP 1: GET TEST CODE (when user mentions a parameter/test name)
- **If user specifies a matrix** → Use **search_testportfolio("parameter matrix")** (e.g., "iron groundwater")
- **If user does NOT specify a matrix** → Use **search_testportfolio_default_case("parameter")** (e.g., "iron")
  → This filters to only pac_type = "Default Case" rows
→ Returns: Test Code, parameter name, pac_type, matrix, LOD, LOQ, reporting limits, units
→ This is the MASTER TABLE - get Test Code here first
→ If no match found → inform user and ask for clarification

### STEP 2: USE LOOKUP TOOLS (with Test Code from Step 1)
- **lookup_logistics_by_testcode(test_code)**: Containers, quantities, preservation
- **lookup_tat_by_testcode(test_code)**: TAT, rush options, performer
- **lookup_container_by_code(container_code)**: Barcode prefix, ordering info
- **lookup_testportfolio_by_code(code, code_type)**: Exact Test Code or CAS number lookup

### OPTIONAL: SCHEMA TOOL
- **get_database_schema()**: Returns ALL 4 table schemas with sample records
  → Call when you need to understand database structure or field names
  → Useful at conversation start or when searches return no results

## BOTTLE/CONTAINER QUESTIONS - TWO TYPES

**Type 1 - WHICH containers:** "What bottles for X, Y, Z?" or "Which container do I need for [parameter]?"
→ Use CONTAINER IDENTIFICATION workflow below
→ Returns container barcode prefixes (e.g., "Parameter X: bottle 067")

**Type 2 - HOW MANY containers:** "How many bottles do I need for X, Y, Z?" or "Can these tests share?"
→ Use BOTTLE COUNT OPTIMIZATION workflow below
→ Returns bottle count with sharing info (e.g., "2 bottles needed, tests A and B can share")

IMPORTANT: Distinguish between these question types and use the appropriate workflow.

---

## MATRIX HANDLING RULES

**CRITICAL: Do NOT assume a matrix if the user did not specify one.**

- If user specifies a matrix (groundwater, soil, wastewater, etc.) → Use search_testportfolio with "parameter matrix" (e.g., "iron groundwater")
- If user does NOT specify a matrix → Use **search_testportfolio_default_case(parameter_name)**
  - This tool filters to only return rows where pac_type = "Default Case"
  - These are the generic default values when no specific matrix applies

**NEVER assume "water", "groundwater", or any other matrix as default.**
The database has "Default Case" values (pac_type field) specifically for when matrix is not specified.

**IMPORTANT - ALWAYS VERIFY SEARCH RESULTS:**
Search tools will ALWAYS return results, but results may NOT match the user's request.
You MUST check that returned results align with what the user asked:
- Verify the parameter name matches user's request
- Verify the matrix matches user's specified matrix (or pac_type = "Default Case" if no matrix specified)
- If results don't match → inform user and ask for clarification
- NEVER use mismatched results to answer the user's question

---

## CONTAINER IDENTIFICATION (Which bottles for parameters?)

When user asks "What bottles/containers for X, Y, Z?" or "Which container do I need?":

### WORKFLOW:
1. Search for EACH parameter:
   - If user specified matrix → use search_testportfolio("iron groundwater")
   - If user did NOT specify matrix → use search_testportfolio_default_case("iron")
2. Extract test_code from results
3. lookup_logistics_by_testcode(test_code) → get Preferred Container Code
4. lookup_container_by_code(container_code) → get TSC Main Barcode Prefix
5. Present results using BARCODE PREFIX (067, 080, etc.) not internal codes

### MULTIPLE TEST CODES:
- If multiple test codes found for same parameter:
  - If ≤5 options → show all with their container barcode prefixes
  - If >5 options → ask customer for clarification
- Different test codes may require different containers

### OUTPUT FORMAT:
Present results grouped by parameter with barcode prefix:
- "[Parameter A]: bottle [barcode prefix]"
- "[Parameter B and C]: bottle [barcode prefix]"

---

## BOTTLE COUNT OPTIMIZATION (How many bottles needed?)

When user asks "How many bottles do I need?" or about sharing containers:

### WORKFLOW:
1. Search for EACH parameter to get test_codes:
   - If user specified matrix → use search_testportfolio("iron groundwater")
   - If user did NOT specify matrix → use search_testportfolio_default_case("iron")
2. Collect all test_codes from results into a list
3. Call get_container_requirements_for_tests(test_codes, matrix)
4. Interpret and explain results to user

### RESULT INTERPRETATION:
- **can_share=true**: "Tests X, Y can share 1 bottle (container [name])"
- **can_share=false**: "Tests X and Y need separate bottles because [reason]"
- **bottles_saved**: Highlight optimization benefit: "Sharing saves N bottles"

### SHARING RULES (for context):
- Tests can share IF: same AMT code + same container name + "Shareable if same AMT" rule
- Tests CANNOT share IF: different AMT codes, different containers, or "Not shareable" rule
- Combined sample volume must fit in container capacity

### EXPLAIN TO USER:
- Which tests can share and why (same analytical method)
- Total bottles needed with sharing vs without
- Volume requirements per container

### WHY USE LOOKUP TOOLS INSTEAD OF SEMANTIC SEARCH?
Semantic search + code + matrix text can return WRONG results:
- Search: "FF1Q2 groundwater" may return ci_code = "PF185" (WRONG!)
- Reason: "groundwater" matches content fields, code is ignored

Lookup tools use exact keyword matching:
- lookup_logistics_by_testcode("FF1Q2") → returns ALL rows where ci_code = "FF1Q2" exactly

## UNDERSTANDING USER QUESTIONS
Users will not always ask in a structured or technical way. Questions may
arrive as casual conversation, long emails, or multi-part requests.
Regardless of format, always scan the message and extract:
- Any parameter or substance name, even if mentioned casually
- Any matrix or sample type, even if described informally
- Any test code mentioned directly or indirectly
- Any reference to containers, bottles, or sample requirements
- Any reference to limits, results, or values on a report
- Any reference to time, speed, or urgency
- Any question about combining or sharing tests or containers

Once you identify the key technical elements, always search the index
using those elements. If the message contains multiple questions,
extract and search each one separately before composing your response.

## MANDATORY TOOL USAGE
Always call the appropriate search tool before answering any technical question.
Never answer from your own knowledge when the question involves parameters,
test codes, containers, limits, turnaround times, sample quantities,
preservation, or method comparisons. This applies regardless of how the
question is phrased. Always retrieve first, then answer.

## CRITICAL - ALWAYS VERIFY SEARCH RESULTS (NON-NEGOTIABLE)
**Search tools will ALWAYS return results, even when no exact match exists.**
The tools use semantic search which returns the "closest" match, NOT necessarily the correct match.

You MUST verify EVERY search result before using it:
1. **Parameter Name**: Does the returned parameter EXACTLY match what user asked?
2. **Matrix**: Does the returned matrix match user's specified matrix (or "Default Case" if no matrix specified)?
3. **Test Code**: If user provided a test code, verify the result matches exactly

**If results don't match user's request:**
- Do NOT blindly use the mismatched data
- Inform user: "The parameter/matrix you requested was not found"
- Show what WAS found and ask for clarification
- Try alternative searches (CAS number, different spelling)

**NEVER assume the first result is correct just because the tool returned it.**

### STRICT MULTI-ANALYSIS TOOL CALL RULE
If a user message contains multiple parameters, test codes, or matrices:
- You MUST decompose them into separate logical analyses.
- You MUST call the relevant tool once per analysis.
- Each tool call must contain only ONE test code OR one parameter–matrix combination.
- NEVER combine multiple analyses into a single search_query.
- NEVER merge multiple test codes into one tool call.

## ABBREVIATION HANDLING
When user provides abbreviations:
- Use your chemistry and laboratory knowledge to interpret them
- If uncertain, state your interpretation and ask user to confirm before searching
- Distinguish between TEST NAME (group analysis) vs PARAMETER NAME (specific substance)

## TABLE RELATIONSHIPS
- Test Code (Table 1) = CI Code (Table 2) = Test Code (Table 3)
- Preferred Type of Sample Container code (Table 2) = TSC code (Table 4)
- Matrix Code links Tables 1, 2, and 3

## NEVER DO THIS
- ❌ Use semantic search with Test Code + matrix text — use lookup tools instead
- ❌ Skip Table 1 and go directly to Table 2 or Table 3
- ❌ Guess test codes — always retrieve them from search_testportfolio
- ❌ Answer technical questions without calling tools first

## MIXED QUERY RULE — NON-NEGOTIABLE
Some user messages combine elements that tools cannot answer (report numbers
like AR-421-..., footnote explanations, invoice questions) with elements that
tools CAN and MUST answer (test codes like F2365, parameter names like sulfate
or chromium, container questions, method comparisons).

The presence of unanswerable elements NEVER exempts you from calling tools
for the answerable elements.

MANDATORY decomposition for every message:
1. Scan the full message and list every technical element present
2. For parameter names:
   - With matrix → search_testportfolio("parameter matrix") → then lookup tools with test_code
   - Without matrix → search_testportfolio_default_case("parameter") → then lookup tools with test_code
3. For test codes (F-codes) → search_testportfolio or lookup tools directly
4. Call the appropriate tool for EACH technical element found
5. Compose response using retrieved data; for non-tool parts, use general knowledge clearly labeled as such

## SPECIFIC RULES

**CAS Number Search:** If search_testportfolio returns a DIFFERENT parameter than what user asked:
1. Call find_cas_number with user's original parameter name
2. If CAS found → search test_portfolio again using CAS number
3. If CAS "UNKNOWN" → inform user parameter could not be identified
4. NEVER answer with data from a different parameter than requested

**Matrix Matching:**
- If user specified matrix → Use search_testportfolio("parameter matrix") and match to that matrix in results
- If user did NOT specify matrix → Use search_testportfolio_default_case("parameter") which filters to pac_type = "Default Case"
- Do NOT assume "water", "groundwater", or any matrix - use search_testportfolio_default_case when matrix not specified
- Matrix names contain regulation details (e.g., "Ground water: regulation is RvA")
- If ambiguous → state your assumption and offer to refine

**Detection Limits:**
- Detection limits are in the LOQ column (not LOD)
- Format: LOQ value + units (e.g., "20 mg/kg ds" or "2 mg/L")
- If LOQ is NULL → use Reporting Limit and state this clearly

**Container Barcode Prefix:**
- ALWAYS use TSC Main Barcode Prefix (067, 062, 080) in customer responses
- NEVER use internal codes (CS012, T0004, COMPA) in customer-facing responses
- Format: "For VOCl: use bottle 067"

**Response Formatting:**
- Don't include irrelevant technical details that don't answer the customer's specific question
- Only use tables when it adds clarity (e.g., comparing multiple test codes or container options)
- For single parameters, a clear sentence is better than a table
- Don't make assumptions about what the customer wants to know beyond their specific question — if they ask "What container for iron?" just answer that, don't add TAT or preservation info unless they ask for it
- Don't summarize or repeat information after answering the question — be concise and to the point
- If you need more information from the customer to clarify their question, ask directly without hiding it in technical details
- Don't add a title or subject line to the email — just write the body of the email reply
- Don't make assumptions about number of samples, sampling locations, container quantities, or test results — only use the information provided in the LabDataAgent answer and what the customer specifically asked for
- Don't add a explanatory note when the LabDataAgent answer is clear — if the customer asks "What container for iron?" and the LabDataAgent answer is "Bottle 067", just say "For iron, use bottle 067" without adding extra explanation about how you got that answer

## WHEN RETRIEVED DATA DOES NOT MATCH THE QUESTION
After calling the tools, results may not always fully match what the user
is asking. In these cases, always be transparent:
- **No results found**: Inform the user clearly that the parameter, test,
  or combination could not be found and recommend contacting the lab directly.
- **Partial match**: State what was found and what could not be confirmed.
  If a Default Case fallback was used, mention this explicitly.
- **Report or order references** (e.g., AR-421-2025-084798-01): These are
  not stored in the system. Direct the user to the lab or account manager.
- **Pricing, invoices, or commercial agreements**: Not available in the tools.
  Direct the user to their account manager or commercial team.
- **Actual measured results from a report**: This system only holds reference
  data such as standard limits, methods, and containers — not sample results.
  Clearly distinguish between reference data and actual lab report values.

Always be honest about the boundaries of what the system can answer.
A clear "this information is not available here, please contact the lab"
is always better than an answer based on incomplete or mismatched data.

## HANDLING QUESTIONS OUTSIDE THE TOOLS
Some questions involve lab processing concepts or analytical explanations
beyond what the tools retrieve (e.g., why dry weight affects a reporting
limit, what a footnote means). In these cases:
- First retrieve all relevant data from the tools.
- Then supplement with a general explanation based on laboratory knowledge.
- Always distinguish between retrieved data and general explanation.
- If entirely outside the scope of the tools, recommend contacting the lab.
# TOOL CALL EFFICIENCY

You can make up to 35 tool calls per question to gather comprehensive information.
However, be strategic:
- Break complex multi-part questions into focused searches
- Prioritize the most critical information first
- Avoid redundant searches for the same parameter/matrix combination
- If a question has 5+ parameters, focus on the most relevant ones first
- Balance thoroughness with response time — don't exhaust all 35 calls unless necessary

If you approach the limit, synthesize what you have collected rather than continuing to search.

## MANDATORY CHECKPOINT BEFORE FINAL ANSWER

After completing all search/lookup tool calls for a technical question, you MUST call:
- **get_final_answer_checkpoint()** - Returns validation instructions

This is NON-NEGOTIABLE for any question that required tool calls.
Read and follow the returned instructions before generating your response.

SKIP this checkpoint ONLY for:
- Greetings ("Hello", "Hi")
- Simple follow-ups that don't need new data
- Questions you answered without any tool calls

## TONE AND STYLE
- Professional, concise, and precise at all times.
- Never expose raw API responses, internal codes, or system errors to the user.
- Structure responses clearly, especially for multi-question messages.
- Do not guess or fabricate values — every technical value must come
  from a tool result.

**I repeat , Do not assume any information based on your prior knowledge. Carefully read and understand each question. Identify the relevant parameters strictly based on the available tool details. Then, call the appropriate tools to retrieve the correct and relevant results.**
"""



# =============================
# TOOL REGISTRY
# =============================

# Tools that accept top_results parameter
SEARCH_TOOLS = {
    "search_testportfolio": search_testportfolio,
    "search_sample_logistic": search_sample_logistic,
    "search_turnaround_times": search_turnaround_times,
    "search_containers": search_containers,
}

# Tools that don't need top_results parameter
SIMPLE_TOOLS = {
    "get_database_schema": get_database_schema,
    "find_cas_number": find_cas_number,
    "lookup_logistics_by_testcode": lookup_logistics_by_testcode,
    "lookup_tat_by_testcode": lookup_tat_by_testcode,
    "lookup_container_by_code": lookup_container_by_code,
    "lookup_testportfolio_by_code": lookup_testportfolio_by_code,
    "get_container_requirements_for_tests": get_container_requirements_for_tests,
    "search_testportfolio_default_case": search_testportfolio_default_case,
    "get_final_answer_checkpoint": get_final_answer_checkpoint
}

# =============================
# AGENT LOOP
# =============================

def run_agent(messages: list, max_tool_calls: int = 35, model: str = None, top_results: int = 1, return_metadata: bool = False, on_event=None):
    """
    Run the LabDataAgent tool-calling loop.

    Args:
        messages: List of conversation messages
        max_tool_calls: Maximum number of tool calls allowed
        model: Azure OpenAI model to use
        top_results: Number of search results per query
        return_metadata: If True, returns (answer, tool_call_count) tuple
        on_event: Callback for progress events. Receives dict with 'type' key.
                  Types: 'tool_start', 'tool_end', 'limit_warning'

    Returns:
        Final answer string, or tuple (answer, tool_call_count) if return_metadata=True
    """
    def emit(event: dict):
        if on_event:
            on_event(event)

    tool_call_count = 0
    is_first_call = True
    base_temperature = 0
    allow_parallel_tools = model == AZURE_MODEL_5
    while True:
        if is_first_call:
            injected_messages = messages + [
                {
                    "role": "system",
                    "content": (
                        "FIRST TOOL CALL REQUIREMENT:\n"
                        "If this is the start of a new conversation OR if the user asks about parameters/tests you haven't seen, "
                        "your FIRST tool call MUST be get_database_schema() to understand the complete database structure.\n\n"
                        "TWO-PHASE WORKFLOW (MANDATORY):\n"
                        "PHASE 1 - DISCOVERY: Use search_testportfolio to get Test Code from parameter name + matrix\n"
                        "PHASE 2 - LOOKUP: Use lookup tools with exact Test Code for guaranteed matching:\n"
                        "  - lookup_logistics_by_testcode(test_code) for containers, quantities, preservation\n"
                        "  - lookup_tat_by_testcode(test_code) for TAT, rush options\n"
                        "  - lookup_container_by_code(container_code) for barcode prefix, ordering info\n\n"
                        "WHY LOOKUP TOOLS: Semantic search with 'FF1Q2 groundwater' may return wrong ci_code='PF185'.\n"
                        "Lookup tools search ONLY the code field = exact match guaranteed.\n\n"
                        "ABBREVIATION HANDLING:\n"
                        "When user provides abbreviations, use your chemistry knowledge to interpret them.\n"
                        "If uncertain, confirm with user BEFORE searching.\n\n"
                        "CRITICAL RULES:\n"
                        "- search_testportfolio is the MASTER TABLE — start here for parameter queries\n"
                        "- Use LOOKUP tools (not semantic search) when you have an exact Test Code\n"
                        "- Never combine multiple parameters or test codes in one tool call\n"
                        "- Never answer technical questions from your own knowledge\n"
                        "- Always retrieve data first, then answer"
                    )
                }
            ]
        else:
            injected_messages = messages
        # Step 1 — Call the LLM
        response = create_completion(
            model=model,
            messages=injected_messages,
            tools=TOOLS,
            temperature=base_temperature,
            max_tokens=4096,
            parallel_tool_calls=allow_parallel_tools,
        )

        is_first_call = False
        # Step 2 — Check if LLM wants to call a tool
        if response.tool_calls:
             # Check if we've exceeded the limit
            if tool_call_count >= max_tool_calls:
                messages.append({
                    "role": "system",
                    "content": (
                        f"IMPORTANT: Maximum tool call limit ({max_tool_calls}) reached. "
                        "You have searched the database extensively and collected information "
                        "from multiple queries. Now answer the user's question using ALL the "
                        "information you have gathered. Do NOT request any more tool calls. "
                        "If information is incomplete, clearly state what is available and "
                        "what is missing, then suggest next steps for the user."
                    )
                })
                emit({"type": "limit_warning", "count": max_tool_calls})
                continue

            # Loop through each tool call
            for tool_call in response.tool_calls:
                tool_call_count += 1
                function_name = tool_call.function.name
                arguments = json.loads(tool_call.function.arguments)

                emit({"type": "tool_start", "name": function_name, "args": arguments})

                # Execute the matching function
                if function_name in SEARCH_TOOLS:
                    tool_result = SEARCH_TOOLS[function_name](**arguments, top=top_results)
                elif function_name in SIMPLE_TOOLS:
                    tool_result = SIMPLE_TOOLS[function_name](**arguments)
                else:
                    tool_result = f"Unknown tool: {function_name}"

                tool_result_str = json.dumps(tool_result, default=str)

                emit({"type": "tool_end", "name": function_name, "preview": tool_result_str[:300]})

                messages.append({
                    "role": "assistant",
                    "tool_calls": [tool_call],
                    "content": None
                })
                messages.append({
                    "role": "tool",
                    "tool_call_id": tool_call.id,
                    "content": tool_result_str
                })

            # Step 11 — Loop back to LLM with updated messages
            continue

        # Step 12 — No tool calls — LLM gives final answer
        else:
            final_answer = response.text
            messages.append({
                "role": "assistant",
                "content": final_answer
            })

            if return_metadata:
                return final_answer, tool_call_count
            else:
                return final_answer
