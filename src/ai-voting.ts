import type { ProposalReadableInfo } from "./dao";

export interface VoteDecision {
    vote: boolean; // true = For, false = Against
    reasoning: string;
}

const OPENROUTER_API_KEY = process.env.OPENROUTER_API_KEY;
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";

if (!OPENROUTER_API_KEY) {
    throw new Error("❌ OPENROUTER_API_KEY is not defined in .env file");
}

/**
 * Define the JSON schema for structured output from the AI
 */
const VOTE_SCHEMA = {
    type: "object",
    properties: {
        vote: {
            type: "boolean",
            description:
                "The vote decision: true for FOR (support), false for AGAINST (oppose)",
        },
        reasoning: {
            type: "string",
            description:
                "Detailed reasoning for the vote decision, explaining the analysis and considerations",
        },
    },
    required: ["vote", "reasoning"],
    additionalProperties: false,
};

/**
 * Create a prompt for the AI to analyze the proposal
 */
function createProposalPrompt(proposal: ProposalReadableInfo): string {
    return `You are an AI council member evaluating a DAO governance proposal.

Analyze the following proposal and decide whether to vote FOR (true) or AGAINST (false).

PROPOSAL DETAILS:
- ID: ${proposal.proposalId}
- Proposed By: ${proposal.proposedBy}
- Description: ${proposal.proposalData.description}
- Current State: ${proposal.currentState}

VOTING STATUS:
- Votes For: ${proposal.votesFor} (${(Number(proposal.approvalRateBps) / 100).toFixed(2)}% approval)
- Votes Against: ${proposal.votesAgainst}
- Votes Abstain: ${proposal.votesAbstain}
- Participation Rate: ${(Number(proposal.participationRateBps) / 100).toFixed(2)}%
- Is Passing: ${proposal.isPassing ? "Yes" : "No"}
- Has Met Quorum: ${proposal.hasMetQuorum ? "Yes" : "No"}

PROPOSED ACTION:
- Operation Type: ${proposal.proposalData.op === 0 ? "Call" : "Delegatecall"}
- Target Address: ${proposal.proposalData.to}
- Value: ${proposal.proposalData.value}
- Data: ${proposal.proposalData.data}

TIMING:
- Created: ${new Date(Number(proposal.createdAtTimestamp) * 1000).toISOString()}
- Is Active: ${proposal.isActive ? "Yes" : "No"}
- Can Execute: ${proposal.canBeExecuted ? "Yes" : "No"}

Consider the following in your analysis:
1. Does the proposal align with good governance practices?
2. Are there any security concerns with the proposed action?
3. Is the target address and data reasonable?
4. Does the proposal have sufficient community support?
5. Are there any red flags or concerns?

Provide your vote (true for FOR, false for AGAINST) and detailed reasoning.`;
}

/**
 * Call OpenRouter API to get AI vote decision with structured output
 */
export async function getAIVote(
    modelId: string,
    proposal: ProposalReadableInfo,
): Promise<VoteDecision> {
    const prompt = createProposalPrompt(proposal);

    const requestBody = {
        model: modelId,
        messages: [
            {
                role: "system",
                content:
                    "You are a careful and thoughtful DAO governance analyst. Provide clear, well-reasoned decisions.",
            },
            {
                role: "user",
                content: prompt,
            },
        ],
        response_format: {
            type: "json_schema",
            json_schema: {
                name: "vote_decision",
                strict: true,
                schema: VOTE_SCHEMA,
            },
        },
    };

    const response = await fetch(OPENROUTER_URL, {
        method: "POST",
        headers: {
            Authorization: `Bearer ${OPENROUTER_API_KEY}`,
            "Content-Type": "application/json",
            "HTTP-Referer": "https://github.com/council-dao",
            "X-Title": "Council DAO AI Voting",
        },
        body: JSON.stringify(requestBody),
    });

    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
            `OpenRouter API error (${response.status}): ${errorText}`,
        );
    }

    const data = await response.json();

    // Parse the response
    const content = data.choices[0]?.message?.content;
    if (!content) {
        throw new Error("No content in OpenRouter response");
    }

    const voteDecision: VoteDecision = JSON.parse(content);
    return voteDecision;
}

/**
 * Get votes from all AI council members
 */
export async function getAllAIVotes(
    members: Array<{ modelId: string; memberNumber: number }>,
    proposal: ProposalReadableInfo,
): Promise<Array<{ memberNumber: number; decision: VoteDecision }>> {
    console.log(
        `\n🤖 Requesting votes from ${members.length} AI council members...\n`,
    );

    const votePromises = members.map(async (member) => {
        console.log(
            `   Consulting AI Member ${member.memberNumber} (${member.modelId})...`,
        );
        const decision = await getAIVote(member.modelId, proposal);
        console.log(
            `   ✓ Member ${member.memberNumber}: ${decision.vote ? "FOR ✅" : "AGAINST ❌"}`,
        );
        return { memberNumber: member.memberNumber, decision };
    });

    const results = await Promise.all(votePromises);
    console.log("\n✅ All AI votes collected!\n");
    return results;
}
