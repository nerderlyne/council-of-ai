import "dotenv/config";
import { initializeMembers } from "./members";
import { fetchProposalReadable } from "./dao";
import { formatEther } from "viem";
import { getAllAIVotes } from "./ai-voting";
import { executeAllVotes, postVoteMessage } from "./vote-execution";
import { logger } from "./logger";

async function main(propId?: string) {
    // Reset logger for new run
    logger.reset();

    // Initialize AI council members
    const members = initializeMembers();

    // Check if a specific proposal ID was provided
    const proposalId = propId ?? process.env.PROPOSAL_ID;

    if (!proposalId) {
        console.error("Define proposal to judge");
        return;
    }

    // Fetch specific proposal
    logger.log(`🔍 Fetching proposal: ${proposalId}\n`);
    const proposal = await fetchProposalReadable(proposalId);

    if (!proposal) {
        throw new Error("❌ Proposal not found");
    }

    logger.log("=".repeat(80));
    logger.log("📋 PROPOSAL OVERVIEW");
    logger.log("=".repeat(80));
    logger.log(`ID:           ${proposal.proposalId}`);
    logger.log(`Proposed By:  ${proposal.proposedBy}`);
    logger.log(`Description:  ${proposal.proposalData.description}`);
    logger.log(`State:        ${proposal.currentState}`);
    logger.log(
        `Status:       ${proposal.isPassing ? "✅ PASSING" : "❌ NOT PASSING"}`,
    );
    logger.log("");

    logger.log("=".repeat(80));
    logger.log("🗳️  VOTING RESULTS");
    logger.log("=".repeat(80));
    logger.log(`For:          ${formatEther(proposal.votesFor)} votes`);
    logger.log(`Against:      ${formatEther(proposal.votesAgainst)} votes`);
    logger.log(`Abstain:      ${formatEther(proposal.votesAbstain)} votes`);
    logger.log(`Total Votes:  ${formatEther(proposal.totalVotesCast)} votes`);
    logger.log();
    logger.log(
        `Participation: ${(Number(proposal.participationRateBps) / 100).toFixed(2)}%`,
    );
    logger.log(
        `Approval:      ${(Number(proposal.approvalRateBps) / 100).toFixed(2)}%`,
    );
    logger.log();

    logger.log("=".repeat(80));
    logger.log("📊 THRESHOLDS & REQUIREMENTS");
    logger.log("=".repeat(80));
    logger.log(
        `Quorum Met:     ${proposal.hasMetQuorum ? "✅ Yes" : "❌ No"}`,
    );
    logger.log(
        `Quorum Needed:  ${formatEther(proposal.quorumRequired)} votes`,
    );
    logger.log(
        `Min YES Met:    ${proposal.hasMetMinimumYes ? "✅ Yes" : "❌ No"}`,
    );
    logger.log(
        `Min YES Needed: ${formatEther(proposal.minimumYesVotesRequired)} votes`,
    );
    logger.log();

    logger.log("=".repeat(80));
    logger.log("⏰ TIMING");
    logger.log("=".repeat(80));
    logger.log(
        `Created:        ${new Date(Number(proposal.createdAtTimestamp) * 1000).toISOString()}`,
    );
    logger.log(`Is Active:      ${proposal.isActive ? "✅ Yes" : "❌ No"}`);
    logger.log(`Is Executed:    ${proposal.isExecuted ? "✅ Yes" : "❌ No"}`);
    logger.log(
        `Can Execute:    ${proposal.canBeExecuted ? "✅ Yes" : "❌ No"}`,
    );

    if (proposal.timeUntilExpiry > 0n) {
        const hours = Number(proposal.timeUntilExpiry) / 3600;
        logger.log(`Time Until Expiry: ${hours.toFixed(2)} hours`);
    }

    if (proposal.timeUntilExecutable > 0n) {
        const hours = Number(proposal.timeUntilExecutable) / 3600;
        logger.log(`Time Until Executable: ${hours.toFixed(2)} hours`);
    }
    logger.log();

    logger.log("=".repeat(80));
    logger.log("🎯 PROPOSAL ACTIONS");
    logger.log("=".repeat(80));
    logger.log(`To:           ${proposal.proposalData.to}`);
    logger.log(`Value:        ${proposal.proposalData.value}`);
    logger.log(`Data:         ${proposal.proposalData.data}`);
    logger.log();

    if (proposal.hasFutarchyPool) {
        logger.log("=".repeat(80));
        logger.log("🎲 FUTARCHY POOL");
        logger.log("=".repeat(80));
        logger.log(
            `Pool Size:    ${formatEther(proposal.futarchyPoolSize)} tokens`,
        );
        logger.log(`Reward Token: ${proposal.futarchyRewardToken}`);
        logger.log(
            `Resolved:     ${proposal.futarchyResolved ? "✅ Yes" : "❌ No"}`,
        );
        if (proposal.futarchyResolved) {
            logger.log(
                `Winner:       ${proposal.futarchyWinner === 1 ? "FOR" : "AGAINST"}`,
            );
        }
        logger.log();
    }

    logger.log("=".repeat(80));

    // Get AI votes from all council members
    const memberInfos = members.map((m) => ({
        modelId: m.modelId,
        memberNumber: m.memberNumber,
    }));

    const aiVotes = await getAllAIVotes(memberInfos, proposal);

    // Display voting decisions
    logger.log("=".repeat(80));
    logger.log("🤖 AI COUNCIL VOTING DECISIONS");
    logger.log("=".repeat(80));
    for (const { memberNumber, decision } of aiVotes) {
        const voteEmoji = decision.vote ? "✅ FOR" : "❌ AGAINST";
        const member = members.find((m) => m.memberNumber === memberNumber);
        logger.log(
            `\nMember ${memberNumber} (${member?.modelId}): ${voteEmoji}`,
        );
        logger.log(`Reasoning: ${decision.reasoning}`);
    }
    logger.log("\n" + "=".repeat(80));

    // Ask user if they want to execute votes
    logger.log(
        "\n⚠️  Ready to execute votes on-chain. This will cost gas fees.",
    );
    logger.log("Press Ctrl+C to cancel, or wait 5 seconds to continue...\n");

    await new Promise((resolve) => setTimeout(resolve, 5000));

    // Execute all votes on-chain
    const voteResults = await executeAllVotes(
        members,
        BigInt(proposalId),
        aiVotes,
    );

    // Display vote execution results
    console.log("=".repeat(80));
    console.log("📜 VOTE EXECUTION SUMMARY");
    console.log("=".repeat(80));
    for (const { memberNumber, txHash, vote } of voteResults) {
        const voteEmoji = vote ? "✅ FOR" : "❌ AGAINST";
        logger.log(
            `Member ${memberNumber}: ${voteEmoji} - TX: ${txHash.slice(0, 10)}...${txHash.slice(-8)}`,
        );
    }
    console.log("=".repeat(80));

    // Post voting reasoning as messages
    console.log(
        "\n💬 Posting voting reasoning to DAO chat (requires badge)...\n",
    );

    // Post messages individually from each member
    await postIndividualMessages(members, BigInt(proposalId), aiVotes);

    // OR use multicall (more efficient, requires caller to have badge):
    // await postAllMessagesMulticall(members[0], BigInt(proposalId), aiVotes, members);

    logger.log("\n✅ Done! All votes executed and reasoning posted.");

    // Save log to file
    logger.saveToFile(`proposal-${proposalId}.log`);
}

async function postIndividualMessages(
    members: ReturnType<typeof initializeMembers>,
    proposalId: bigint,
    aiVotes: Array<{ memberNumber: number; decision: any }>,
) {
    for (const { memberNumber, decision } of aiVotes) {
        const member = members.find((m) => m.memberNumber === memberNumber);
        if (!member) continue;

        try {
            await postVoteMessage(
                member,
                proposalId,
                decision.vote,
                decision.reasoning,
            );
            await new Promise((resolve) => setTimeout(resolve, 1000));
        } catch (error) {
            logger.log(
                `   ⚠️  Member ${memberNumber} cannot post (may not have badge): ${error instanceof Error ? error.message : "Unknown error"}`,
            );
        }
    }
}

main().catch(console.error);
