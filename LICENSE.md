# Atom Forge: its licence

Atom Forge is made of two kinds of things, and they are on different terms.

## Other people's work, on its own licences

- The quantum-bonds code translated from tblite, simple-dftd3 and dftd4 (`tools/xtb/`, `src/xtb.js`), and the g-xTB
  module built from axtb (`gx/`, `src/wasm/gxtb.wasm`): the GNU Lesser General Public License, version 3 or (at your
  option) any later version. Its text is `LICENSES/LGPL-3.0.txt`, and the GNU General Public License it builds on is
  `LICENSES/GPL-3.0.txt`.
- What those translations took from mctc-lib: the Apache License, version 2.0 (`LICENSES/Apache-2.0.txt`).
- The Rust crates compiled into the g-xTB module: the MIT licence, or licences that offer it; `gx/CRATES.md` lists
  them with their texts.

`THIRD-PARTY-NOTICES.md` says what came from where, what was changed, and what has not been gone through yet.

The source of these parts, with the changes made to them and how to run the game with your own versions of them,
comes with the game itself, wherever you got it: Help → Other people's work → Download the source of the LGPL parts
(the Windows app also has it in its `licenses` folder). It is also at https://github.com/graybob74/atom-forge.

## Everything else: Atom Forge's own

No licence is granted for the rest: the game's own code, data, pictures and text. The repository is public so that it
can be read, and the game is free to play, but it is not open source: beyond what GitHub's terms allow for every
public repository, copying it, changing it or passing it on needs the owner's permission (graybob74 on GitHub).

One permission is given to everyone, because the Lesser General Public License asks for it (version 3, section 4):
you may change the parts under that licence, build and run the game with your changed versions of them, and reverse
engineer the game as far as debugging those changes needs. `THIRD-PARTY-NOTICES.md` says how to build it.
