# Voice bench results

Run 2026-12-13T05:03:27.274Z. 12 reference phrases (gu), audio from `bench\audio`.

| Engine | Clips | Failed | WER | CER | Field accuracy | Confident wrong | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference | 12 | 0 | 0.0% | 0.0% | 100.0% | 0 | 0 ms | 0 ms |
| sarvam | 12 | 0 | 48.1% | 40.2% | 91.7% | 0 | 226 ms | 1268 ms |

Field accuracy = our parser, run on the transcript, gives exactly the expected member and amounts. A failed call counts as a miss.
Confident wrong = the parser read amounts that are wrong and did not ask again (read-back is then the only guard). Keep it at 0.

- **reference**: our parser on the reference text itself (no speech engine): the best any engine can score
- **sarvam**: 12 of 12 phrases had audio

## reference by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| gu | 12 | 0 | 0.0% | 0.0% | 100.0% |

## sarvam by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| gu | 12 | 0 | 48.1% | 40.2% | 91.7% |

First 1 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| gu-03 | બચત સો હપ્તો પાંચસો | बचत 100 हप्तो 500। | asked back |
