/** Every test starts with no key resting in the Sarvam key pool (its state is per process). */
import { beforeEach } from 'vitest';
import { resetKeyPool } from '@/lib/voice/key-pool';

beforeEach(() => resetKeyPool());
