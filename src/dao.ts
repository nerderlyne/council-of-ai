import { createPublicClient, http, type Address, type Hex } from "viem";
import { mainnet } from "viem/chains";
import { DAO_ABI } from "./constants/DAO";

export const DAO_ADDRESS = process.env.DAO_ADDRESS as Address;

if (!DAO_ADDRESS) {
    throw new Error("❌ DAO_ADDRESS is not defined in .env file");
}

export interface ProposalData {
    type: "PROPOSAL";
    op: number;
    to: Address;
    value: string;
    data: Hex;
    nonce: Hex;
    description: string;
}

export interface ProposalInfo {
    proposalId: bigint;
    proposalData: ProposalData;
    state: ProposalState;
    tallies: {
        forVotes: bigint;
        againstVotes: bigint;
        abstainVotes: bigint;
    };
    createdAt: bigint;
    snapshotBlock: bigint;
    proposer: Address;
    messageIndex: number;
}

export interface ProposalReadableInfo {
    // Original proposal data from messages
    proposalData: ProposalData;
    messageIndex: number;

    // On-chain readable data
    proposalId: bigint;
    proposedBy: Address;
    currentState: string;
    isExecuted: boolean;
    isActive: boolean;
    canBeExecuted: boolean;

    // Timing
    createdAtTimestamp: bigint;
    queuedAtTimestamp: bigint;
    snapshotBlockNumber: bigint;
    timeUntilExpiry: bigint;
    timeUntilExecutable: bigint;

    // Voting
    votesFor: bigint;
    votesAgainst: bigint;
    votesAbstain: bigint;
    totalVotesCast: bigint;
    totalSupplyAtSnapshot: bigint;

    // Thresholds
    quorumRequired: bigint;
    minimumYesVotesRequired: bigint;
    hasMetQuorum: boolean;
    hasMetMinimumYes: boolean;
    isPassing: boolean;

    // Metrics
    participationRateBps: bigint;
    approvalRateBps: bigint;

    // Futarchy
    hasFutarchyPool: boolean;
    futarchyRewardToken: Address;
    futarchyPoolSize: bigint;
    futarchyResolved: boolean;
    futarchyWinner: number;
}

export enum ProposalState {
    Unopened = 0,
    Active = 1,
    Queued = 2,
    Succeeded = 3,
    Defeated = 4,
    Expired = 5,
    Executed = 6,
}

// Create a public client for reading from the blockchain
export function createDaoClient() {
    // You may need to configure this with your RPC URL
    const rpcUrl = process.env.RPC_URL || "https://eth.llamarpc.com";

    return createPublicClient({
        chain: mainnet,
        transport: http(rpcUrl),
    });
}

/**
 * Parse a message string to extract proposal data
 */
function parseProposalMessage(message: string): ProposalData | null {
    // Look for the PROPOSAL_DATA markers
    const startMarker = "<<<PROPOSAL_DATA";
    const endMarker = "PROPOSAL_DATA>>>";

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
            parsed.type === "PROPOSAL" &&
            typeof parsed.op === "number" &&
            typeof parsed.to === "string" &&
            typeof parsed.value === "string" &&
            typeof parsed.data === "string" &&
            typeof parsed.nonce === "string" &&
            typeof parsed.description === "string"
        ) {
            return parsed as ProposalData;
        }

        return null;
    } catch (error) {
        console.error("Failed to parse proposal JSON:", error);
        return null;
    }
}

/**
 * Fetch all messages from the DAO contract and parse proposal data
 */
export async function fetchAllProposals(): Promise<ProposalInfo[]> {
    const client = createDaoClient();
    const proposals: ProposalInfo[] = [];

    console.log("📡 Fetching messages from DAO contract...\n");

    // Get total message count
    const messageCount = await client.readContract({
        address: DAO_ADDRESS,
        abi: DAO_ABI,
        functionName: "getMessageCount",
    });

    console.log(`📝 Found ${messageCount} total messages\n`);

    // Fetch and parse each message
    for (let i = 0; i < Number(messageCount); i++) {
        const message = await client.readContract({
            address: DAO_ADDRESS,
            abi: DAO_ABI,
            functionName: "messages",
            args: [BigInt(i)],
        });

        const proposalData = parseProposalMessage(message);

        if (proposalData) {
            // Compute the proposal ID using the onchain function
            const proposalId = await client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "proposalId",
                args: [
                    proposalData.op,
                    proposalData.to,
                    BigInt(proposalData.value),
                    proposalData.data,
                    proposalData.nonce,
                ],
            });

            // Fetch proposal state and details
            const [state, tallies, createdAt, snapshotBlock, proposer] =
                await Promise.all([
                    client.readContract({
                        address: DAO_ADDRESS,
                        abi: DAO_ABI,
                        functionName: "state",
                        args: [proposalId],
                    }),
                    client.readContract({
                        address: DAO_ADDRESS,
                        abi: DAO_ABI,
                        functionName: "tallies",
                        args: [proposalId],
                    }),
                    client.readContract({
                        address: DAO_ADDRESS,
                        abi: DAO_ABI,
                        functionName: "createdAt",
                        args: [proposalId],
                    }),
                    client.readContract({
                        address: DAO_ADDRESS,
                        abi: DAO_ABI,
                        functionName: "snapshotBlock",
                        args: [proposalId],
                    }),
                    client.readContract({
                        address: DAO_ADDRESS,
                        abi: DAO_ABI,
                        functionName: "proposerOf",
                        args: [proposalId],
                    }),
                ]);

            const proposalInfo: ProposalInfo = {
                proposalId,
                proposalData,
                state,
                tallies: {
                    forVotes: tallies[0],
                    againstVotes: tallies[1],
                    abstainVotes: tallies[2],
                },
                createdAt,
                snapshotBlock: BigInt(snapshotBlock),
                proposer,
                messageIndex: i,
            };

            proposals.push(proposalInfo);

            console.log(`✅ Found proposal in message #${i}`);
            console.log(`   ID: ${proposalId}`);
            console.log(`   Description: ${proposalData.description}`);
            console.log(`   State: ${ProposalState[state]}`);
            console.log(
                `   Votes - For: ${tallies[0]}, Against: ${tallies[1]}, Abstain: ${tallies[2]}\n`,
            );
        }
    }

    console.log(`\n🎉 Found ${proposals.length} proposal(s) total\n`);

    return proposals;
}

/**
 * Fetch a specific proposal by its ID
 */
export async function fetchProposalById(
    proposalId: bigint | string,
): Promise<ProposalInfo | null> {
    const client = createDaoClient();
    const id = typeof proposalId === "string" ? BigInt(proposalId) : proposalId;

    console.log(`📡 Fetching proposal with ID: ${id}...\n`);

    try {
        // Fetch proposal details
        const [state, tallies, createdAt, snapshotBlock, proposer] =
            await Promise.all([
                client.readContract({
                    address: DAO_ADDRESS,
                    abi: DAO_ABI,
                    functionName: "state",
                    args: [id],
                }),
                client.readContract({
                    address: DAO_ADDRESS,
                    abi: DAO_ABI,
                    functionName: "tallies",
                    args: [id],
                }),
                client.readContract({
                    address: DAO_ADDRESS,
                    abi: DAO_ABI,
                    functionName: "createdAt",
                    args: [id],
                }),
                client.readContract({
                    address: DAO_ADDRESS,
                    abi: DAO_ABI,
                    functionName: "snapshotBlock",
                    args: [id],
                }),
                client.readContract({
                    address: DAO_ADDRESS,
                    abi: DAO_ABI,
                    functionName: "proposerOf",
                    args: [id],
                }),
            ]);

        // Try to find the original proposal data in messages
        const messageCount = await client.readContract({
            address: DAO_ADDRESS,
            abi: DAO_ABI,
            functionName: "getMessageCount",
        });

        let proposalData: ProposalData | null = null;
        let messageIndex = -1;

        for (let i = 0; i < Number(messageCount); i++) {
            const message = await client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "messages",
                args: [BigInt(i)],
            });

            const parsed = parseProposalMessage(message);
            if (parsed) {
                const computedId = await client.readContract({
                    address: DAO_ADDRESS,
                    abi: DAO_ABI,
                    functionName: "proposalId",
                    args: [
                        parsed.op,
                        parsed.to,
                        BigInt(parsed.value),
                        parsed.data,
                        parsed.nonce,
                    ],
                });

                if (computedId === id) {
                    proposalData = parsed;
                    messageIndex = i;
                    break;
                }
            }
        }

        if (!proposalData) {
            console.log(
                "⚠️  Proposal data not found in messages, returning partial info\n",
            );
            // Return partial info without the original proposal data
            return {
                proposalId: id,
                proposalData: {
                    type: "PROPOSAL",
                    op: 0,
                    to: "0x0000000000000000000000000000000000000000",
                    value: "0",
                    data: "0x",
                    nonce: "0x0000000000000000000000000000000000000000000000000000000000000000",
                    description: "Unknown (not found in messages)",
                },
                state,
                tallies: {
                    forVotes: tallies[0],
                    againstVotes: tallies[1],
                    abstainVotes: tallies[2],
                },
                createdAt,
                snapshotBlock: BigInt(snapshotBlock),
                proposer,
                messageIndex: -1,
            };
        }

        console.log(`✅ Found proposal!`);
        console.log(`   Description: ${proposalData.description}`);
        console.log(`   State: ${ProposalState[state]}`);
        console.log(
            `   Votes - For: ${tallies[0]}, Against: ${tallies[1]}, Abstain: ${tallies[2]}\n`,
        );

        return {
            proposalId: id,
            proposalData,
            state,
            tallies: {
                forVotes: tallies[0],
                againstVotes: tallies[1],
                abstainVotes: tallies[2],
            },
            createdAt,
            snapshotBlock: BigInt(snapshotBlock),
            proposer,
            messageIndex,
        };
    } catch (error) {
        console.error("❌ Failed to fetch proposal:", error);
        return null;
    }
}

const STATE_NAMES = [
    "Unopened",
    "Active",
    "Queued",
    "Succeeded",
    "Defeated",
    "Expired",
    "Executed",
];

/**
 * Fetch a specific proposal by its ID with comprehensive readable data
 */
export async function fetchProposalReadable(
    proposalId: bigint | string,
): Promise<ProposalReadableInfo | null> {
    const client = createDaoClient();
    const id = typeof proposalId === "string" ? BigInt(proposalId) : proposalId;

    console.log(`📡 Fetching proposal with ID: ${id} (comprehensive)...\n`);

    try {
        // Fetch all proposal data from existing contract functions
        const [
            state,
            tallies,
            createdAt,
            snapshotBlock,
            proposer,
            executed,
            queuedAt,
            supplySnapshot,
        ] = await Promise.all([
            client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "state",
                args: [id],
            }),
            client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "tallies",
                args: [id],
            }),
            client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "createdAt",
                args: [id],
            }),
            client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "snapshotBlock",
                args: [id],
            }),
            client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "proposerOf",
                args: [id],
            }),
            client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "executed",
                args: [id],
            }),
            client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "queuedAt",
                args: [id],
            }),
            client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "supplySnapshot",
                args: [id],
            }),
        ]);

        // Try to find the original proposal data in messages
        const messageCount = await client.readContract({
            address: DAO_ADDRESS,
            abi: DAO_ABI,
            functionName: "getMessageCount",
        });

        let proposalData: ProposalData | null = null;
        let messageIndex = -1;

        for (let i = 0; i < Number(messageCount); i++) {
            const message = await client.readContract({
                address: DAO_ADDRESS,
                abi: DAO_ABI,
                functionName: "messages",
                args: [BigInt(i)],
            });

            const parsed = parseProposalMessage(message);
            if (parsed) {
                const computedId = await client.readContract({
                    address: DAO_ADDRESS,
                    abi: DAO_ABI,
                    functionName: "proposalId",
                    args: [
                        parsed.op,
                        parsed.to,
                        BigInt(parsed.value),
                        parsed.data,
                        parsed.nonce,
                    ],
                });

                if (computedId === id) {
                    proposalData = parsed;
                    messageIndex = i;
                    break;
                }
            }
        }

        if (!proposalData) {
            console.log(
                "⚠️  Proposal data not found in messages, using placeholder\n",
            );
            proposalData = {
                type: "PROPOSAL",
                op: 0,
                to: "0x0000000000000000000000000000000000000000",
                value: "0",
                data: "0x",
                nonce: "0x0000000000000000000000000000000000000000000000000000000000000000",
                description: "Unknown (not found in messages)",
            };
        }

        // Compute readable metrics client-side
        const votesFor = tallies[0];
        const votesAgainst = tallies[1];
        const votesAbstain = tallies[2];
        const totalVotesCast = votesFor + votesAgainst + votesAbstain;

        // Calculate participation and approval rates
        const participationRateBps =
            supplySnapshot > 0n
                ? (totalVotesCast * 10000n) / supplySnapshot
                : 0n;
        const approvalRateBps =
            totalVotesCast > 0n ? (votesFor * 10000n) / totalVotesCast : 0n;

        // Determine status flags
        const currentState = STATE_NAMES[state] || "Unknown";
        const isActive = state === ProposalState.Active;
        const isPassing =
            state === ProposalState.Succeeded ||
            state === ProposalState.Queued;
        const canBeExecuted =
            state === ProposalState.Succeeded ||
            (state === ProposalState.Queued && queuedAt > 0n);

        console.log(`✅ Found proposal!`);
        console.log(`   Description: ${proposalData.description}`);
        console.log(`   State: ${currentState}`);
        console.log(`   Passing: ${isPassing}`);
        console.log(`   Can Execute: ${canBeExecuted}\n`);

        return {
            proposalData,
            messageIndex,
            proposalId: id,
            proposedBy: proposer,
            currentState,
            isExecuted: executed,
            isActive,
            canBeExecuted,
            createdAtTimestamp: createdAt,
            queuedAtTimestamp: queuedAt,
            snapshotBlockNumber: BigInt(snapshotBlock),
            timeUntilExpiry: 0n, // Would need proposalTTL from contract to calculate
            timeUntilExecutable: 0n, // Would need timelockDelay from contract to calculate
            votesFor,
            votesAgainst,
            votesAbstain,
            totalVotesCast,
            totalSupplyAtSnapshot: supplySnapshot,
            quorumRequired: 0n, // Would need quorum settings from contract
            minimumYesVotesRequired: 0n, // Would need min yes setting from contract
            hasMetQuorum: isPassing, // Approximation based on state
            hasMetMinimumYes: isPassing, // Approximation based on state
            isPassing,
            participationRateBps,
            approvalRateBps,
            hasFutarchyPool: false, // Would need to query futarchy mapping
            futarchyRewardToken:
                "0x0000000000000000000000000000000000000000" as Address,
            futarchyPoolSize: 0n,
            futarchyResolved: false,
            futarchyWinner: 0,
        };
    } catch (error) {
        console.error("❌ Failed to fetch proposal:", error);
        return null;
    }
}
