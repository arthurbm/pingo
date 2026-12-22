# Search in the page, over the Notes the Session already has

Every browser receives the **Notes** its **Session** may see when it connects, and each change after that. Search matches those **Notes** in the page and asks the server nothing.

This keeps the promises of [Restricted Sessions](0003-restricted-sessions.md) with one filter instead of two. The server applies permission when it builds the snapshot, so matching can only reach what was already allowed. A work browser has no private text, result or count to leak, and it cannot say that something is hidden because it does not know. When access to a **Note** ends, the event that takes it off the screen also takes it out of the results.

Matching on the server would run inside the owner's Durable Object, which handles one thing at a time, and every letter typed would compete with saving. In the page it costs the server nothing, keeps working when the connection drops, and no query leaves the browser. [Measured with 5,000 **Notes**](../research/interface.md#search-feasibility), the first letter takes about 0.2 s and each later one a few frames.

## Consequences

- Search covers what the page has. Before the first snapshot it says so instead of claiming that nothing matches.
- The snapshot decides how far this goes. It carries every body on every connection, so its size grows with all the text a person keeps. If it has to be split or shortened, search must move with it.
- **Labels** are matched in the page like the text. In a work browser the list to choose from comes from the same **Notes**, so suggestions stay inside the **Session**. So would a list of distinct words for misspellings.
- Archived **Notes** come with the snapshot, so they are found. Versions would be found only if they reached the page.
