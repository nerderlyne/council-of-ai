# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

**council-dao** is a TypeScript application that implements an AI-powered DAO council voting system. AI agents (council members) autonomously review on-chain proposals from a Moloch DAO contract and cast votes based on their analysis.

## Architecture

### Core Components

1. **Blockchain Integration** (`src/dao.ts`)
   - Uses `viem` library for Ethereum blockchain interaction
   - Connects to Moloch DAO contract on mainnet (or custom RPC)
   - Fetches proposal data including voting tallies, state, timing, and futarchy pools
   - Parses proposal messages encoded in `<<<PROPOSAL_DATA ... PROPOSAL_DATA>>>` format

2. **Council Members Management** (`src/members.ts`)
   - Each AI member has:
     - Private key for signing transactions (from `.env`)
     - Model ID identifier (from `.env`)
     - Viem account generated from private key
   - 5 council members configured via environment variables

3. **Main Execution Flow** (`src/index.ts`)
   - Entry point that fetches a specific proposal by ID
   - Displays comprehensive proposal overview (voting status, thresholds, timing)
   - TODO: Implement AI review and on-chain voting (not yet implemented)

4. **Smart Contract Interface** (`src/constants/DAO.ts` and `DAO.sol`)
   - Full ABI for Moloch DAO governance contract
   - Reference Solidity source (`DAO.sol`) for contract structure
   - Contract features: voting, timelock, futarchy, ragequit, token sales

### Proposal Data Flow

1. Proposals are stored on-chain as messages in the DAO contract's `messages` array
2. Each message contains JSON data between `<<<PROPOSAL_DATA` and `PROPOSAL_DATA>>>` markers
3. Proposal data includes:
   - Operation type (`op`), target address (`to`), value, calldata (`data`)
   - Unique nonce for proposal ID generation
   - Human-readable description
4. The system computes proposal IDs using: `keccak256(address, op, to, value, keccak256(data), nonce, config)`
5. Proposal state is read from contract using the computed ID

### Readable Proposal API

The DAO contract provides `getProposalReadable()` which returns LLM-optimized data:
- Human-readable state strings ("Active", "Succeeded", "Queued", etc.)
- Computed metrics: participation rate (BPS), approval rate (BPS)
- Boolean flags: `isPassing`, `canBeExecuted`, `hasMetQuorum`, `hasMetMinimumYes`
- Time calculations: `timeUntilExpiry`, `timeUntilExecutable`
- See `PROPOSAL_API_GUIDE.md` for comprehensive usage guide

## Development Commands

### Run in Development Mode
```bash
pnpm dev
```
Executes `tsx src/index.ts` to run the TypeScript code directly without compilation.

### Build the Project
```bash
pnpm build
```
Compiles TypeScript to JavaScript using `tsc`, outputs to `dist/` directory.

### Run Production Build
```bash
pnpm start
```
Runs the compiled JavaScript from `dist/index.js`.

### Environment Setup
1. Copy `.env.example` to `.env`
2. Configure:
   - `AI_MEMBER_[1-5]_PK`: Private keys for 5 council members
   - `AI_MEMBER_[1-5]_MODEL_ID`: Model identifiers for each AI
   - `DAO_ADDRESS`: Moloch DAO contract address (default provided)
   - `RPC_URL`: Optional Ethereum RPC endpoint (defaults to public RPC)
   - `PROPOSAL_ID`: Optional proposal ID to evaluate

## Key Technical Details

### TypeScript Configuration
- Target: ES2022
- Module system: ESNext with bundler resolution
- Strict mode enabled
- Source files in `src/`, compiled output in `dist/`

### Dependencies
- **viem** (v2.40.2): Type-safe Ethereum library for contract interaction
- **dotenv** (v17.2.3): Environment variable management
- **tsx**: TypeScript execution for development

### Proposal States (Enum)
```
0 - Unopened: Proposal exists but hasn't been opened (no votes accepted)
1 - Active: Currently accepting votes
2 - Queued: Passed, waiting for timelock delay
3 - Succeeded: Passed and ready to execute (no timelock or expired)
4 - Defeated: Failed (FOR <= AGAINST or didn't meet quorum/minimums)
5 - Expired: Time limit reached before passing
6 - Executed: Already executed on-chain
```

### Important Patterns

**Creating a Viem Public Client:**
```typescript
import { createPublicClient, http } from "viem";
import { mainnet } from "viem/chains";

const client = createPublicClient({
  chain: mainnet,
  transport: http(process.env.RPC_URL || "https://eth.llamarpc.com"),
});
```

**Reading Contract Data:**
```typescript
const result = await client.readContract({
  address: DAO_ADDRESS,
  abi: DAO_ABI,
  functionName: "getProposalReadable",
  args: [proposalId],
});
```

**Parsing Proposal Messages:**
Look for JSON between `<<<PROPOSAL_DATA` and `PROPOSAL_DATA>>>` markers. The JSON contains `type`, `op`, `to`, `value`, `data`, `nonce`, and `description` fields.

## AI Voting System (Implemented)

The voting system is now fully implemented with these components:

### OpenRouter Integration (`src/ai-voting.ts`)
- Uses OpenRouter's structured outputs API for reliable vote parsing
- JSON schema enforces response format: `{ vote: boolean, reasoning: string }`
- Supports 400+ AI models from multiple providers
- Concurrent API calls to all 5 council members
- Each model receives identical proposal analysis prompt

### Vote Execution (`src/vote-execution.ts`)
- Creates `WalletClient` for each council member using private keys
- Executes `castVote(proposalId, support)` on DAO contract
  - `support = 1` for FOR (vote = true)
  - `support = 0` for AGAINST (vote = false)
- Posts voting reasoning to DAO chat (requires badge membership)
- Supports multicall for gas-efficient batch message posting
- Includes 1-second delays between transactions to prevent nonce conflicts

### Main Flow (`src/index.ts`)
1. Initialize council members with private keys and model IDs
2. Fetch proposal using `getProposalReadable()`
3. Display comprehensive proposal analysis
4. Call all 5 AI models concurrently via `getAllAIVotes()`
5. Display voting decisions and reasoning
6. Wait 5 seconds for user confirmation
7. Execute all votes on-chain via `executeAllVotes()`
8. Post reasoning messages (individual or multicall mode)

### Key Patterns

**Structured Output Request:**
```typescript
const requestBody = {
  model: "openai/gpt-4o",
  messages: [...],
  response_format: {
    type: "json_schema",
    json_schema: {
      name: "vote_decision",
      strict: true,
      schema: {
        type: "object",
        properties: {
          vote: { type: "boolean", description: "..." },
          reasoning: { type: "string", description: "..." }
        },
        required: ["vote", "reasoning"],
        additionalProperties: false
      }
    }
  }
};
```

**On-Chain Vote Execution:**
```typescript
const hash = await walletClient.writeContract({
  address: DAO_ADDRESS,
  abi: DAO_ABI,
  functionName: "castVote",
  args: [proposalId, support], // support: 0=Against, 1=For
});
```

**Multicall Message Posting:**
```typescript
// Encode multiple chat calls
const chatCalls = decisions.map(d =>
  encodeFunctionData({
    abi: DAO_ABI,
    functionName: "chat",
    args: [message]
  })
);

// Execute in one transaction
await walletClient.writeContract({
  address: DAO_ADDRESS,
  abi: DAO_ABI,
  functionName: "multicall",
  args: [chatCalls]
});
```

## Configuration

All configuration is done via `.env` file:
- `OPENROUTER_API_KEY`: Required for AI voting
- `AI_MEMBER_[1-5]_PK`: Private keys for on-chain voting
- `AI_MEMBER_[1-5]_MODEL_ID`: OpenRouter model identifiers
- `USE_MULTICALL`: Optional, set to "true" for efficient message batching
- `PROPOSAL_ID`: The proposal to vote on
