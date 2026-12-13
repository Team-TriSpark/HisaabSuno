# Voice bench results

Run 2026-12-13T05:02:07.373Z. 12 reference phrases (pa), audio from `bench\audio`.

**No speech engine was measured in this run.** Only the parser ceiling below is real; see "Skipped".

| Engine | Clips | Failed | WER | CER | Field accuracy | Confident wrong | p50 | p95 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| reference | 12 | 0 | 0.0% | 0.0% | 100.0% | 0 | 0 ms | 0 ms |

Field accuracy = our parser, run on the transcript, gives exactly the expected member and amounts. A failed call counts as a miss.
Confident wrong = the parser read amounts that are wrong and did not ask again (read-back is then the only guard). Keep it at 0.

- **reference**: our parser on the reference text itself (no speech engine): the best any engine can score

## reference by language

| Language | Clips | Failed | WER | CER | Field accuracy |
| --- | ---: | ---: | ---: | ---: | ---: |
| pa | 12 | 0 | 0.0% | 0.0% | 100.0% |

## Skipped

- none: no saved transcripts at bench\transcripts\none-pa.json
