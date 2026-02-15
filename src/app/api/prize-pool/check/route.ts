/**
 * GET /api/prize-pool/check?address=0x...
 * Check if a wallet address has deposited 10 MON to the PrizePool contract.
 */

import { NextRequest, NextResponse } from 'next/server';
import { createPublicClient, http, defineChain } from 'viem';
import { PRIZE_POOL_ADDRESS, PRIZE_POOL_ABI } from '@/lib/monad/prizePool';

const MONAD_RPC = process.env.MONAD_RPC_URL || 'https://rpc.monad.xyz';

const monadChain = defineChain({
  id: 143,
  name: 'Monad',
  nativeCurrency: { name: 'Monad', symbol: 'MON', decimals: 18 },
  rpcUrls: { default: { http: [MONAD_RPC] } },
  blockExplorers: { default: { name: 'MonadVision', url: 'https://monadvision.com' } },
});

const client = createPublicClient({
  chain: monadChain,
  transport: http(MONAD_RPC),
});

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const address = searchParams.get('address');

  if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
    return NextResponse.json({ error: 'Invalid or missing address' }, { status: 400 });
  }

  try {
    const hasDeposited = await client.readContract({
      address: PRIZE_POOL_ADDRESS,
      abi: PRIZE_POOL_ABI,
      functionName: 'hasDeposited',
      args: [address as `0x${string}`],
    });

    return NextResponse.json({
      address: address.toLowerCase(),
      hasDeposited: !!hasDeposited,
    });
  } catch (e) {
    console.error('Prize pool check error:', e);
    return NextResponse.json(
      { error: e instanceof Error ? e.message : 'Failed to check deposit status' },
      { status: 500 }
    );
  }
}
