# Voice bench results

Run 2026-12-13T04:02:59.274Z. 70 reference phrases (hi, mr, bn, kn, en), audio from `bench\audio-noisy10`.

| Engine | Clips | Failed | WER | CER | Field accuracy | Confident wrong | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference | 70 | 0 | 0.0% | 0.0% | 100.0% | 0 | 0 ms | 0 ms |
| sarvam | 70 | 0 | 50.4% | 46.1% | 92.9% | 0 | 211 ms | 338 ms |

Field accuracy = our parser, run on the transcript, gives exactly the expected member and amounts. A failed call counts as a miss.
Confident wrong = the parser read amounts that are wrong and did not ask again (read-back is then the only guard). Keep it at 0.

- **reference**: our parser on the reference text itself (no speech engine): the best any engine can score
- **sarvam**: 70 of 70 phrases had audio

## reference by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| hi | 22 | 0 | 0.0% | 0.0% | 100.0% |
| en | 12 | 0 | 0.0% | 0.0% | 100.0% |
| mr | 12 | 0 | 0.0% | 0.0% | 100.0% |
| bn | 12 | 0 | 0.0% | 0.0% | 100.0% |
| kn | 12 | 0 | 0.0% | 0.0% | 100.0% |

## sarvam by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| hi | 22 | 0 | 62.0% | 57.2% | 81.8% |
| en | 12 | 0 | 47.2% | 41.7% | 91.7% |
| mr | 12 | 0 | 44.3% | 42.8% | 100.0% |
| bn | 12 | 0 | 48.3% | 43.4% | 100.0% |
| kn | 12 | 0 | 40.6% | 36.0% | 100.0% |

First 5 misses:

| id | reference | heard | result |
| --- | --- | --- | --- |
| hi-01 | सौ बचत | 100 बचत 250। | asked back |
| hi-05 | पचास ब्याज | 50, 52। | asked back |
| hi-08 | डेढ़ हज़ार किस्त | 1500 के 32। | asked back |
| hi-22 | paanch sau kisht | 500 स्किष्ट। | asked back |
| en-05 | fifty fine | 55. | asked back |
