import {
    createWalletClient,
    http,
    type Address,
    type WalletClient,
    type Hex,
    encodeFunctionData,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { mainnet } from "viem/chains";
import { DAO_ABI } from "./constants/DAO";
import { DAO_ADDRESS } from "./dao";
import type { CouncilMember } from "./members";
import type { VoteDecision } from "./ai-voting";

export interface VoteData {
    type: "VOTE";
    proposalId: string;
    voter: Address;
    support: number;
    modelId: string;
    reasoning: string;
    votedAt: number;
}

/**
 * Create a wallet client for signing transactions
 */
function createVoterWalletClient(privateKey: Hex): WalletClient {
    const account = privateKeyToAccount(privateKey);
    const rpcUrl = process.env.RPC_URL || "https://eth.llamarpc.com";

    return createWalletClient({
        account,
        chain: mainnet,
        transport: http(rpcUrl),
    });
}

/**
 * Execute a single vote on-chain
 * @param member Council member with account and model ID
 * @param proposalId The proposal ID to vote on
 * @param vote true = For (1), false = Against (0)
 * @returns Transaction hash
 */
export async function executeVote(
    member: CouncilMember,
    proposalId: bigint,
    vote: boolean,
): Promise<Hex> {
    // Create wallet client with member's private key
    const walletClient = createWalletClient({
        account: member.account,
        chain: mainnet,
        transport: http(process.env.RPC_URL || "https://eth.llamarpc.com"),
    });

    // Convert vote to support value: true -> 1 (For), false -> 0 (Against)
    const support = vote ? 1 : 0;

    console.log(
        `   📝 Submitting vote from Member ${member.memberNumber} (${member.account.address})...`,
    );

    // Execute the vote transaction
    const hash = await walletClient.writeContract({
        address: DAO_ADDRESS,
        abi: DAO_ABI,
        functionName: "castVote",
        args: [proposalId, support],
    });

    console.log(
        `   ✓ Vote submitted! TX: ${hash.slice(0, 10)}...${hash.slice(-8)}`,
    );

    return hash;
}

/**
 * Execute all votes from AI council members
 */
export async function executeAllVotes(
    members: CouncilMember[],
    proposalId: bigint,
    decisions: Array<{ memberNumber: number; decision: VoteDecision }>,
): Promise<Array<{ memberNumber: number; txHash: Hex; vote: boolean }>> {
    console.log(`\n🗳️  Executing votes on-chain for proposal ${proposalId}...\n`);

    const results = [];

    for (const { memberNumber, decision } of decisions) {
        const member = members.find((m) => m.memberNumber === memberNumber);
        if (!member) {
            console.error(`   ❌ Member ${memberNumber} not found, skipping...`);
            continue;
        }

        try {
            const txHash = await executeVote(member, proposalId, decision.vote);
            results.push({ memberNumber, txHash, vote: decision.vote });

            // Small delay between transactions to avoid nonce issues
            await new Promise((resolve) => setTimeout(resolve, 1000));
        } catch (error) {
            console.error(
                `   ❌ Failed to execute vote for Member ${memberNumber}:`,
                error,
            );
            // Continue with other votes even if one fails
        }
    }

    console.log(`\n✅ Executed ${results.length} votes on-chain!\n`);

    return results;
}

/**
 * Post a message to the DAO chat with voting reasoning
 */
export async function postVoteMessage(
    member: CouncilMember,
    proposalId: bigint,
    vote: boolean,
    reasoning: string,
): Promise<Hex> {
    const walletClient = createWalletClient({
        account: member.account,
        chain: mainnet,
        transport: http(process.env.RPC_URL || "https://eth.llamarpc.com"),
    });

    // Create structured vote data
    const voteData = {
        type: "VOTE",
        proposalId: proposalId.toString(),
        voter: member.account.address,
        support: vote ? 1 : 0,
        modelId: member.modelId,
        reasoning: reasoning,
        votedAt: Math.floor(Date.now() / 1000),
    };

    // Format the message with VOTE_DATA markers (similar to PROPOSAL_DATA)
    const message = `<<<VOTE_DATA\n${JSON.stringify(voteData, null, 2)}\nVOTE_DATA>>>`;

    console.log(
        `   💬 Posting reasoning from Member ${member.memberNumber}...`,
    );

    // Post the message
    const hash = await walletClient.writeContract({
        address: DAO_ADDRESS,
        abi: DAO_ABI,
        functionName: "chat",
        args: [message],
    });

    console.log(`   ✓ Message posted! TX: ${hash.slice(0, 10)}...${hash.slice(-8)}`);

    return hash;
}

/**
 * Use multicall to post all messages in a single transaction from one account
 * Note: This requires the caller to have a badge (DAO membership)
 */
export async function postAllMessagesMulticall(
    caller: CouncilMember,
    proposalId: bigint,
    decisions: Array<{ memberNumber: number; decision: VoteDecision }>,
    members: CouncilMember[],
): Promise<Hex> {
    console.log(
        `\n💬 Posting all voting reasoning via multicall from Member ${caller.memberNumber}...\n`,
    );

    const walletClient = createWalletClient({
        account: caller.account,
        chain: mainnet,
        transport: http(process.env.RPC_URL || "https://eth.llamarpc.com"),
    });

    // Prepare multicall data for each chat message
    const chatCalls: Hex[] = [];

    for (const { memberNumber, decision } of decisions) {
        const member = members.find((m) => m.memberNumber === memberNumber);
        if (!member) continue;

        // Create structured vote data
        const voteData = {
            type: "VOTE",
            proposalId: proposalId.toString(),
            voter: member.account.address,
            support: decision.vote ? 1 : 0,
            modelId: member.modelId,
            reasoning: decision.reasoning,
            votedAt: Math.floor(Date.now() / 1000),
        };

        // Format the message with VOTE_DATA markers
        const message = `<<<VOTE_DATA\n${JSON.stringify(voteData, null, 2)}\nVOTE_DATA>>>`;

        console.log(`   📝 Encoding message for Member ${memberNumber}...`);

        // Encode the chat function call
        const encodedCall = encodeFunctionData({
            abi: DAO_ABI,
            functionName: "chat",
            args: [message],
        });

        chatCalls.push(encodedCall);
    }

    console.log(
        `   🔧 Executing multicall with ${chatCalls.length} messages...`,
    );

    // Execute multicall
    const hash = await walletClient.writeContract({
        address: DAO_ADDRESS,
        abi: DAO_ABI,
        functionName: "multicall",
        args: [chatCalls],
    });

    console.log(`   ✅ Multicall executed! TX: ${hash.slice(0, 10)}...${hash.slice(-8)}`);

    return hash;
}

/**
 * Parse a message string to extract vote data
 * Similar to parseProposalMessage in dao.ts
 */
export function parseVoteMessage(message: string): VoteData | null {
    // Look for the VOTE_DATA markers
    const startMarker = "<<<VOTE_DATA";
    const endMarker = "VOTE_DATA>>>";

    const startIdx = message.indexOf(startMarker);
    const endIdx = message.indexOf(endMarker);

    if (startIdx === -1 || endIdx === -1) {
        return null;
    }

    // Extract the JSON content between markers
    const jsonStart = startIdx + startMarker.length;
    const jsonContent = message.substring(jsonStart, endIdx).trim();

    try {
        const parsed = JSON.parse(jsonContent);

        // Validate the parsed data has all required fields
        if (
            parsed.type === "VOTE" &&
            typeof parsed.proposalId === "string" &&
            typeof parsed.voter === "string" &&
            typeof parsed.support === "number" &&
            typeof parsed.modelId === "string" &&
            typeof parsed.reasoning === "string" &&
            typeof parsed.votedAt === "number"
        ) {
            return parsed as VoteData;
        }

        return null;
    } catch (error) {
        console.error("Failed to parse vote JSON:", error);
        return null;
    }
}
