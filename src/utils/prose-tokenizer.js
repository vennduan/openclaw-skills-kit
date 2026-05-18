/**
 * prose-tokenizer.js
 * Tokenizer for OpenProse v0 syntax.
 * Simple line-by-line tokenizer with indentation tracking.
 */

const TOKEN_TYPES = {
  INPUT: 'INPUT',
  SESSION: 'SESSION',
  AGENT: 'AGENT',
  LET: 'LET',
  PARALLEL: 'PARALLEL',
  FOR: 'FOR',
  IF: 'IF',
  ELIF: 'ELIF',
  ELSE: 'ELSE',
  REPEAT: 'REPEAT',
  AS: 'AS',
  TRY: 'TRY',
  CATCH: 'CATCH',
  FINALLY: 'FINALLY',
  USING: 'USING',
  IN: 'IN',
  IDENT: 'IDENT',
  STRING: 'STRING',
  NUMBER: 'NUMBER',
  COLON: 'COLON',
  PIPE: 'PIPE',
  LBRACE: 'LBRACE',
  RBRACE: 'RBRACE',
  LBRACKET: 'LBRACKET',
  RBRACKET: 'RBRACKET',
  COMMA: 'COMMA',
  EQUALS: 'EQUALS',
  DOT: 'DOT',
  NEWLINE: 'NEWLINE',
  EOF: 'EOF',
};

const KEYWORDS = {
  'input': TOKEN_TYPES.INPUT,
  'session': TOKEN_TYPES.SESSION,
  'agent': TOKEN_TYPES.AGENT,
  'let': TOKEN_TYPES.LET,
  'parallel': TOKEN_TYPES.PARALLEL,
  'for': TOKEN_TYPES.FOR,
  'if': TOKEN_TYPES.IF,
  'elif': TOKEN_TYPES.ELIF,
  'else': TOKEN_TYPES.ELSE,
  'repeat': TOKEN_TYPES.REPEAT,
  'as': TOKEN_TYPES.AS,
  'try': TOKEN_TYPES.TRY,
  'catch': TOKEN_TYPES.CATCH,
  'finally': TOKEN_TYPES.FINALLY,
  'using': TOKEN_TYPES.USING,
  'in': TOKEN_TYPES.IN,
};

/**
 * Tokenize .prose content into a flat token stream.
 * Handles indentation separately - the parser decides when to use indent/dedent.
 */
function tokenize(content) {
  const tokens = [];
  const lines = content.split('\n');
  let lineNum = 1;

  function isSpace(ch) {
    return ch === ' ' || ch === '\t';
  }

  function isAlpha(ch) {
    return (ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_';
  }

  function isDigit(ch) {
    return ch >= '0' && ch <= '9';
  }

  function isAlphaNum(ch) {
    return isAlpha(ch) || isDigit(ch);
  }

  function isStringQuote(ch) {
    return ch === '"' || ch === "'";
  }

  // Process each line
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const rawLine = lines[lineIdx];

    // Calculate indent
    let indent = 0;
    while (indent < rawLine.length && isSpace(rawLine[indent])) indent++;

    const line = rawLine.trim();
    lineNum++;

    // Empty line or comment
    if (line === '' || line.startsWith('#')) {
      tokens.push({ type: TOKEN_TYPES.NEWLINE, value: '', line: lineNum });
      continue;
    }

    // Tokenize the line
    let i = 0;
    while (i < line.length) {
      const ch = line[i];

      // String literal
      if (isStringQuote(ch)) {
        const quote = ch;
        let str = '';
        i++;
        while (i < line.length) {
          const c = line[i];
          if (c === '\\' && i + 1 < line.length) {
            str += line[i + 1];
            i += 2;
          } else if (c === quote) {
            i++;
            break;
          } else {
            str += c;
            i++;
          }
        }
        tokens.push({ type: TOKEN_TYPES.STRING, value: str, line: lineNum });
        continue;
      }

      // Number
      if (isDigit(ch)) {
        let num = '';
        let hasDot = false;
        while (i < line.length && (isDigit(line[i]) || (line[i] === '.' && !hasDot))) {
          if (line[i] === '.') hasDot = true;
          num += line[i];
          i++;
        }
        tokens.push({ type: TOKEN_TYPES.NUMBER, value: parseFloat(num), line: lineNum });
        continue;
      }

      // Identifier or keyword
      if (isAlpha(ch)) {
        let word = '';
        while (i < line.length && isAlphaNum(line[i])) {
          word += line[i];
          i++;
        }

        const tokenType = KEYWORDS[word];
        if (tokenType) {
          tokens.push({ type: tokenType, value: word, line: lineNum });
        } else {
          tokens.push({ type: TOKEN_TYPES.IDENT, value: word, line: lineNum });
        }
        continue;
      }

      // Punctuation
      switch (ch) {
        case ':':
          tokens.push({ type: TOKEN_TYPES.COLON, value: ':', line: lineNum });
          break;
        case '|':
          tokens.push({ type: TOKEN_TYPES.PIPE, value: '|', line: lineNum });
          break;
        case '=':
          if (line[i + 1] === '>') {
            tokens.push({ type: TOKEN_TYPES.EQUALS, value: '=>', line: lineNum });
            i++;
          } else {
            tokens.push({ type: TOKEN_TYPES.EQUALS, value: '=', line: lineNum });
          }
          break;
        case '{':
          tokens.push({ type: TOKEN_TYPES.LBRACE, value: '{', line: lineNum });
          break;
        case '}':
          tokens.push({ type: TOKEN_TYPES.RBRACE, value: '}', line: lineNum });
          break;
        case '[':
          tokens.push({ type: TOKEN_TYPES.LBRACKET, value: '[', line: lineNum });
          break;
        case ']':
          tokens.push({ type: TOKEN_TYPES.RBRACKET, value: ']', line: lineNum });
          break;
        case '(':
          tokens.push({ type: TOKEN_TYPES.LPAREN, value: '(', line: lineNum });
          break;
        case ')':
          tokens.push({ type: TOKEN_TYPES.RPAREN, value: ')', line: lineNum });
          break;
        case ',':
          tokens.push({ type: TOKEN_TYPES.COMMA, value: ',', line: lineNum });
          break;
        case '.':
          tokens.push({ type: TOKEN_TYPES.DOT, value: '.', line: lineNum });
          break;
        default:
          // Skip unknown chars
          break;
      }
      i++;
    }

    tokens.push({ type: TOKEN_TYPES.NEWLINE, value: '', line: lineNum });
  }

  tokens.push({ type: TOKEN_TYPES.EOF, value: '', line: lineNum });
  return tokens;
}

module.exports = { tokenize, TOKEN_TYPES };
