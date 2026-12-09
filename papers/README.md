# Papers for the website

Put a file named after a paper's DOI in the folder for its year, and the paper appears as a card in
**Publications** on https://ankushs0128.github.io after the site rebuilds (a few minutes). The title,
authors and journal are read from Crossref, the same place doi.org gets them.

    papers/2026/10.64898_2026.12.10.123456.jpg

- **The file name is the DOI with `/` written as `_`.** The DOI `10.64898/2026.12.10.123456` becomes
  `10.64898_2026.12.10.123456`.
- **With a figure:** a JPG, PNG, WebP or TIFF. It shows when the card is hovered, like the other papers.
  The published copy is resized and has its metadata removed.
- **Without a figure:** an empty text file, `10.64898_2026.12.10.123456.txt`.
- **The folder is the year** the card is listed under. For a new year, make a new folder (`papers/2027/`).

How to add one:

- On github.com: open `papers/2026`, then **Add file → Upload files**, drag in the file, **Commit changes**.
  (For a new year, drag in a folder named with the year that holds the file.)
- On the Mac: put the file in `~/ankushs0128.github.io/papers/2026/`, then commit and push in GitHub Desktop.

Good to know:

- **Upload only after the paper is public.** Files here can be seen by anyone who opens this repository,
  so a figure from a preprint should go up only once bioRxiv has posted it. If Crossref does not know the
  DOI yet, the card is left out and the site tries again at the next rebuild (at least once a day).
- **These cards come first.** Papers on the ORCID record are also added to the page automatically, but
  a DOI that has a card from this folder is not added a second time from ORCID.
- Papers already written into the page are left as they are; a file here for the same DOI is ignored.
- To take a card down, delete its file here.
