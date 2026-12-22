# Search in the page, over the Notes the Session already has

Every browser receives the **Notes** its **Session** may see when it connects, and each change after that. Search matches those **Notes** in the page and asks the server nothing.

This keeps the promises of [Restricted Sessions](0003-restricted-sessions.md) with one filter instead of two. The server applies permission when it builds the snapshot, so matching can only reach what was already allowed. A work browser has no private text, result or count to leak, and it cannot say that something is hidden because it does not know. When access to a **Note** ends, the event that takes it off the screen also takes it out of the results.

Matching on the server would run inside the owner's Durable Object, which handles one thing at a time, and every letter typed would compete with saving. In the page it costs the server nothing, keeps working when the connection drops, and no query leaves the browser. [Measured with 5,000 **Notes**](../research/interface.md#search-feasibility), the first letter takes about 0.2 s and each later one a few frames.

## Misspellings

A word one edit or one swapped pair away from a word of these **Notes** is offered in a group of its own, below what matches. The specification asks for a stored list of distinct words. It was written with a search on the server in mind, and here the list stays in the page's memory and is stored nowhere: a second copy would need its own permission filter and its own erasure, and could keep a word after its **Note** left.

The list is made again from each version of the **Notes**, and from nothing else. A word is therefore out of it as soon as the last **Note** with it is moved out of reach, erased or lost with the end of access. Splitting 5,000 **Notes** into words takes about 0.3 s, too long for a letter typed. So it happens while the browser is idle, from the moment the search opens, and the words of each **Note** are kept as long as that **Note** does not change. Until the list is ready there are no suggestions, and exact matches never wait for them.

## Consequences

- Search covers what the page has. Before the first snapshot it says so instead of claiming that nothing matches.
- The snapshot decides how far this goes. It carries every body on every connection, so its size grows with all the text a person keeps. If it has to be split or shortened, search must move with it.
- **Labels** are matched in the page like the text. In a work browser the list to choose from comes from the same **Notes**, so suggestions stay inside the **Session**.
- Archived **Notes** come with the snapshot, so they are found. Versions would be found only if they reached the page.
