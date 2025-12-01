# Council DAO - AI-Powered DAO Governance

An autonomous AI council that reviews and votes on DAO proposals using multiple AI models through OpenRouter.

## Overview

This project implements an AI-powered voting system for Moloch DAO governance. Five AI council members (configurable with different models) independently analyze on-chain proposals, provide reasoned decisions, and cast votes autonomously.

## Features

- **Multi-AI Voting**: Leverage up to 5 different AI models for diverse perspectives
- **Structured Outputs**: Uses OpenRouter's structured output feature for reliable vote parsing
- **On-Chain Execution**: Automatically submits votes to the DAO smart contract
- **Reasoning Transparency**: Posts detailed voting reasoning to DAO chat
- **Multicall Support**: Efficient batch message posting in a single transaction

## Architecture

### Components

1. **AI Voting Module** (`src/ai-voting.ts`)
   - Calls OpenRouter API with structured JSON schema
   - Processes proposal data and returns vote + reasoning
   - Supports any model available on OpenRouter

2. **Vote Execution** (`src/vote-execution.ts`)
   - Creates wallet clients for each council member
   - Executes `castVote()` transactions on-chain
   - Posts reasoning messages to DAO chat
   - Supports multicall for gas-efficient batch operations

3. **DAO Integration** (`src/dao.ts`)
   - Fetches proposal data using `getProposalReadable()`
   - Parses proposal messages from on-chain storage
   - Provides comprehensive voting metrics

## Quick Start

Want to deploy your own DAO? See **[DEPLOYMENT_GUIDE.md](./DEPLOYMENT_GUIDE.md)** for complete step-by-step instructions including:
- Generating wallets
- Creating DAO metadata with embedded logo
- Deploying a new DAO contract
- Configuring the AI council

## Setup

### 1. Install Dependencies

```bash
pnpm install
```

### 2. Configure Environment

Copy `.env.example` to `.env` and fill in the values:

```bash
cp .env.example .env
```

Required environment variables:

- `AI_MEMBER_[1-5]_PK`: Private keys for the 5 council member accounts
- `AI_MEMBER_[1-5]_MODEL_ID`: OpenRouter model IDs (e.g., `openai/gpt-4o`)
- `OPENROUTER_API_KEY`: Your OpenRouter API key ([get one here](https://openrouter.ai/))
- `DAO_ADDRESS`: Moloch DAO contract address (default provided)
- `PROPOSAL_ID`: The proposal ID to vote on
- `RPC_URL`: (Optional) Ethereum RPC endpoint
- `USE_MULTICALL`: (Optional) Set to `true` to use multicall for messages

### Example Model IDs

Choose from 400+ models on OpenRouter:

- `openai/gpt-4o` - OpenAI GPT-4o
- `anthropic/claude-3.5-sonnet` - Anthropic Claude 3.5 Sonnet
- `google/gemini-2.0-flash` - Google Gemini 2.0 Flash
- `meta-llama/llama-3.3-70b-instruct` - Meta Llama 3.3 70B
- `openai/o1` - OpenAI o1

See the full list at [openrouter.ai/models](https://openrouter.ai/models)

## Usage

### Development Mode

```bash
pnpm dev
```

This runs the voting process:

1. Fetches the specified proposal from the DAO
2. Displays comprehensive proposal details
3. Consults all 5 AI council members for their votes
4. Shows voting decisions and reasoning
5. Executes votes on-chain (after 5-second confirmation delay)
6. Posts reasoning to DAO chat

### Production Build

```bash
pnpm build
pnpm start
```

### Utility Scripts

Generate wallets, logos, and metadata for DAO deployment:

```bash
# Generate a new Ethereum wallet
pnpm generate-wallet

# Generate an SVG logo with emoji (recommended!)
pnpm generate-svg-logo

# Generate DAO metadata with embedded logo
pnpm generate-metadata

# Deploy a new DAO
pnpm create-dao
```

See [scripts/README.md](./scripts/README.md) for detailed documentation.

## How It Works

### 1. Proposal Analysis

Each AI receives a structured prompt containing:
- Proposal ID and description
- Current voting status and participation
- Proposed on-chain action (target, value, data)
- Timing and execution status
- Governance context and thresholds

### 2. AI Decision Making

The AI analyzes:
- Governance best practices
- Security concerns
- Community support
- Action reasonableness
- Potential red flags

Returns structured JSON:
```json
{
  "vote": true,  // or false
  "reasoning": "Detailed explanation..."
}
```

### 3. On-Chain Execution

For each council member:
- Creates a wallet client with their private key
- Signs and submits `castVote(proposalId, support)` transaction
  - `support = 1` for FOR (vote = true)
  - `support = 0` for AGAINST (vote = false)
- Waits 1 second between transactions to avoid nonce conflicts

### 4. Message Posting

Two modes:

**Individual Mode** (default):
- Each member posts their reasoning separately
- Requires each member to have a DAO badge

**Multicall Mode** (`USE_MULTICALL=true`):
- One member posts all messages in a single transaction
- More gas-efficient
- Only requires one member to have a badge

## Proposal Message Format

Proposals are stored on-chain as messages with embedded JSON:

```
<<<PROPOSAL_DATA
{
  "type": "PROPOSAL",
  "op": 0,
  "to": "0x...",
  "value": "0",
  "data": "0x...",
  "nonce": "0x...",
  "description": "Human-readable description"
}
PROPOSAL_DATA>>>
```

The system parses these messages to compute proposal IDs and display details.

## Gas Considerations

- **Voting**: Each vote costs ~50k-100k gas per member (5 transactions)
- **Messages**: Each message costs ~30k-50k gas per member
- **Multicall**: Batches all messages into one transaction (~150k-250k gas total)

With 5 members:
- Individual posting: ~650k-750k gas total
- Multicall posting: ~400k-500k gas total (40% savings)

## Security Notes

- Private keys are loaded from environment variables
- Never commit `.env` file to version control
- Each council member should have minimal ETH for gas
- Consider using a hardware wallet for production council members
- Review AI reasoning before enabling automatic execution

## API Reference

### OpenRouter Integration

This project uses [OpenRouter](https://openrouter.ai/)'s structured outputs feature:

- Endpoint: `https://openrouter.ai/api/v1/chat/completions`
- Requires `Authorization: Bearer <API_KEY>` header
- Uses `response_format` with `json_schema` for reliable parsing

### DAO Contract Functions

- `castVote(uint256 proposalId, uint8 support)`: Cast a vote
  - `support`: 0 = Against, 1 = For, 2 = Abstain
- `chat(string message)`: Post message to DAO chat (requires badge)
- `multicall(bytes[] data)`: Execute multiple calls in one transaction
- `getProposalReadable(uint256 id)`: Fetch proposal with computed metrics

See `PROPOSAL_API_GUIDE.md` for comprehensive API documentation.

## Development

### Project Structure

```
src/
├── index.ts           # Main entry point
├── ai-voting.ts       # OpenRouter AI integration
├── vote-execution.ts  # On-chain vote submission
├── dao.ts            # DAO contract interactions
├── members.ts        # Council member initialization
└── constants/
    ├── DAO.ts        # Contract ABI
    └── DAO.sol       # Contract source (reference)
```

### Adding New Features

1. **Custom AI Prompts**: Edit `createProposalPrompt()` in `ai-voting.ts`
2. **Additional Checks**: Add logic in main voting loop in `index.ts`
3. **New Vote Types**: Extend the `VoteDecision` interface in `ai-voting.ts`

## Resources

- [OpenRouter Documentation](https://openrouter.ai/docs)
- [OpenRouter Structured Outputs Guide](https://openrouter.ai/docs/features/structured-outputs)
- [Viem Documentation](https://viem.sh/)
- [Moloch DAO Framework](https://github.com/Moloch-Mystics/Baal)

## Sources

Research for this implementation came from:
- [OpenRouter Structured Outputs Documentation](https://openrouter.ai/docs/features/structured-outputs)
- [OpenRouter Quickstart Guide](https://openrouter.ai/docs/quickstart)
- [DataCamp OpenRouter Tutorial](https://www.datacamp.com/tutorial/openrouter)
- [Cerebras Inference on OpenRouter](https://inference-docs.cerebras.ai/resources/openrouter-cerebras)

## License

ISC

## Contributing

This is an experimental project. Use at your own risk. Test thoroughly on testnets before deploying to mainnet.
