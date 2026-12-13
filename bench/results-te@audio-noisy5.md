# Voice bench results

Run 2026-12-13T04:26:29.140Z. 12 reference phrases (te), audio from `bench\audio-noisy5`.

| Engine | Clips | Failed | WER | CER | Field accuracy | Confident wrong | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference | 12 | 0 | 0.0% | 0.0% | 100.0% | 0 | 0 ms | 0 ms |
| sarvam | 12 | 0 | 48.3% | 36.6% | 91.7% | 0 | 276 ms | 1131 ms |

Field accuracy = our parser, run on the transcript, gives exactly the expected member and amounts. A failed call counts as a miss.
Confident wrong = the parser read amounts that are wrong and did not ask again (read-back is then the only guard). Keep it at 0.

- **reference**: our parser on the reference text itself (no speech engine): the best any engine can score
- **sarvam**: 12 of 12 phrases had audio

## reference by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| te | 12 | 0 | 0.0% | 0.0% | 100.0% |

## sarvam by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| te | 12 | 0 | 48.3% | 36.6% | 91.7% |

First 1 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| te-08 | రెండు వేలు పొదుపు | 2000 పొదుపు 115. | asked back |
