import { privateKeyToAccount } from "viem/accounts";
import type { PrivateKeyAccount } from "viem";

export interface CouncilMember {
    account: PrivateKeyAccount;
    modelId: string;
    memberNumber: number;
}

export function initializeMembers(): CouncilMember[] {
    console.log("🔧 Initializing AI Council Members...\n");

    const members: CouncilMember[] = [];

    for (let i = 1; i <= 5; i++) {
        const pkEnvVar = `AI_MEMBER_${i}_PK`;
        const modelEnvVar = `AI_MEMBER_${i}_MODEL_ID`;

        const privateKey = process.env[pkEnvVar];
        const modelId = process.env[modelEnvVar];

        if (!privateKey) {
            throw new Error(
                `❌ ${pkEnvVar} is not defined. Please set it in your .env file.`,
            );
        }

        if (!modelId) {
            throw new Error(
                `❌ ${modelEnvVar} is not defined. Please set it in your .env file.`,
            );
        }

        const account = privateKeyToAccount(privateKey as `0x${string}`);

        members.push({
            account,
            modelId,
            memberNumber: i,
        });

        console.log(
            `✓ Member ${i} | Model: ${modelId} | Address: ${account.address}`,
        );
    }

    console.log("\n✅ All council members initialized successfully!\n");

    return members;
}
