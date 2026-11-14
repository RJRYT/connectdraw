# Socket protocol

Socket authentication uses `handshake.auth.token` (short-lived access JWT). A room must be joined before sending room events; membership is checked against MongoDB on join and each persisted operation/message.

| Event               | Direction       | Payload / behavior                                                    |
| ------------------- | --------------- | --------------------------------------------------------------------- |
| `room:join`         | client → server | `{roomId}`; membership checked                                        |
| `room:joined`       | server → client | `{roomId, version}`                                                   |
| `room:leave`        | client → server | `{roomId}`                                                            |
| `drawing:operation` | client ↔ server | `{id, roomId, type, strokeId?, points?, style?}`; callback `{ok,seq}` |
| `chat:message`      | client ↔ server | `{roomId,body}`; callback `{ok,id}`                                   |
| `chat:new-message`  | server → room   | persisted message                                                     |
| `chat:typing`       | client → server | `{roomId,typing}`                                                     |
| `presence:updated`  | server → room   | basic online presence event                                           |
| `room:error`        | server → client | `{message}`                                                           |

The broader event names in the product specification (batched points, delivery/read receipts, reconnect delta protocol, push notifications) are planned but not yet implemented. Drawing currently sends one complete stroke on pointer-up rather than live point batches.
