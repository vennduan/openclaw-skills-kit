/**
 * prose-parser.js
 * Line-by-line recursive descent parser for OpenProse v0 syntax.
 */

const fs = require('fs');

/**
 * Parse a .prose file into an AST.
 */
function parseFile(filePath) {
  const content = fs.readFileSync(filePath, 'utf8');
  return parse(content, filePath);
}

/**
 * Parse .prose content into an AST.
 */
function parse(content, filename = '<input>') {
  const lines = content.split('\n');
  const errors = [];
  let i = 0;

  function indentLevel(line) {
    let spaces = 0;
    for (const ch of line) {
      if (ch === ' ') spaces++;
      else if (ch === '\t') spaces += 2;
      else break;
    }
    return Math.floor(spaces / 2);
  }

  function peekLine(offset = 0) {
    return lines[i + offset] || '';
  }

  function currentLine() {
    return lines[i];
  }

  function advance() {
    const line = lines[i];
    i++;
    return line;
  }

  function skipBlankLines() {
    while (i < lines.length && (lines[i].trim() === '' || lines[i].trim().startsWith('#'))) {
      i++;
    }
  }

  /**
   * Extract variable references from a string: {var}, {var.sub}, {var[0]}
   */
  function extractVars(str) {
    const vars = [];
    if (!str) return vars;
    const re = /\{([^}]+)\}/g;
    let match;
    while ((match = re.exec(str)) !== null) {
      vars.push(match[1]);
    }
    return vars;
  }

  /**
   * Parse a value from a string: "value", [a, b, c], {a, b}, number, boolean
   */
  function parseValue(str) {
    str = str.trim();
    if (str.startsWith('"') && str.endsWith('"')) return str.slice(1, -1);
    if (str.startsWith("'") && str.endsWith("'")) return str.slice(1, -1);
    if (str === 'true') return true;
    if (str === 'false') return false;
    if (str === 'null' || str === '~') return null;
    if (/^\d+$/.test(str)) return parseInt(str, 10);
    if (/^\d+\.\d+$/.test(str)) return parseFloat(str);

    // Array
    if (str.startsWith('[') && str.endsWith(']')) {
      const inner = str.slice(1, -1).trim();
      if (!inner) return [];
      return inner.split(',').map(s => parseValue(s.trim()));
    }

    return str;
  }

  /**
   * Parse key-value properties at same or greater indent
   * Returns { props, endIdx }
   */
  function parseProperties(baseIndent, startIdx) {
    const props = {};
    let j = startIdx;
    const lineCount = lines.length;

    while (j < lineCount) {
      const line = lines[j];
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith('#')) { j++; continue; }

      const lineIndent = indentLevel(line);
      if (lineIndent <= baseIndent) break;

      const colonIdx = trimmed.indexOf(':');
      if (colonIdx === -1) { j++; continue; }

      const key = trimmed.slice(0, colonIdx).trim();
      const rest = trimmed.slice(colonIdx + 1).trim();

      if (rest === '' || rest === ':') {
        // Nested block or empty value
        j++;
        const nestedLines = [];
        const nestedBaseIndent = indentLevel(line);
        while (j < lineCount) {
          const nextLine = lines[j];
          if (!nextLine.trim() || nextLine.trim().startsWith('#')) { j++; continue; }
          if (indentLevel(nextLine) <= baseIndent) break;
          nestedLines.push(nextLine);
          j++;
        }
        if (nestedLines.length > 0) {
          props[key] = parseBlockContent(nestedLines, 0, indentLevel(nestedLines[0]));
        } else {
          props[key] = null;
        }
      } else if (key === 'using' && rest.startsWith('{')) {
        // using: { a, b, c }
        j++;
        const context = [];
        const ctxContent = rest.slice(1, rest.endsWith('}') ? -1 : undefined);
        if (ctxContent) {
          ctxContent.split(',').forEach(s => {
            const item = s.trim();
            if (item) context.push(item);
          });
        }
        while (j < lineCount) {
          const nextLine = lines[j];
          if (!nextLine.trim() || nextLine.trim().startsWith('#')) { j++; continue; }
          if (indentLevel(nextLine) <= baseIndent) break;
          // Continue reading context items
          const nextTrimmed = nextLine.trim();
          if (nextTrimmed.startsWith('{')) {
            const content = nextTrimmed.slice(1, nextTrimmed.endsWith('}') ? -1 : undefined);
            content.split(',').forEach(s => {
              const item = s.trim();
              if (item) context.push(item);
            });
          } else {
            nextTrimmed.split(',').forEach(s => {
              const item = s.trim();
              if (item) context.push(item);
            });
          }
          j++;
          if (nextTrimmed.endsWith('}')) break;
        }
        props.using = context;
      } else if (rest.startsWith('[')) {
        // Array value
        j++;
        let arrContent = rest;
        while (j < lineCount && !arrContent.endsWith(']')) {
          arrContent += ' ' + lines[j].trim();
          j++;
        }
        props[key] = parseValue(arrContent);
      } else if (rest.startsWith('{')) {
        // Object shorthand
        j++;
        let objContent = rest;
        while (j < lineCount && !objContent.endsWith('}')) {
          objContent += ' ' + lines[j].trim();
          j++;
        }
        const inner = objContent.slice(1, objContent.endsWith('}') ? -1 : undefined);
        const items = inner.split(',').map(s => s.trim()).filter(s => s);
        props[key] = items;
      } else {
        // Simple value
        props[key] = parseValue(rest);
        if (typeof props[key] === 'string') {
          props[key + '_vars'] = extractVars(props[key]);
        }
        j++;
      }
    }

    return { props, endIdx: j };
  }

  /**
   * Parse block content (key-value pairs and nested blocks)
   */
  function parseBlockContent(blockLines, startIdx, baseIndent) {
    const content = {};
    let i = startIdx;
    const lineCount = blockLines.length;

    while (i < lineCount) {
      const line = blockLines[i];
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith('#')) { i++; continue; }

      const lineIndent = indentLevel(line);

      if (lineIndent < baseIndent) break;

      if (lineIndent === baseIndent) {
        const colonIdx = trimmed.indexOf(':');
        if (colonIdx === -1) { i++; continue; }

        const key = trimmed.slice(0, colonIdx).trim();
        const rest = trimmed.slice(colonIdx + 1).trim();

        if (rest === '' || rest === ':') {
          // Nested block
          i++;
          const nestedLines = [];
          while (i < lineCount) {
            const nextLine = blockLines[i];
            if (!nextLine.trim() || nextLine.trim().startsWith('#')) { i++; continue; }
            if (indentLevel(nextLine) <= baseIndent) break;
            nestedLines.push(nextLine);
            i++;
          }
          if (nestedLines.length > 0) {
            content[key] = parseBlockContent(nestedLines, 0, indentLevel(nestedLines[0]));
          } else {
            content[key] = null;
          }
        } else {
          content[key] = parseValue(rest);
          if (typeof content[key] === 'string') {
            content[key + '_vars'] = extractVars(content[key]);
          }
          i++;
        }
      } else {
        i++;
      }
    }

    return content;
  }

  /**
   * Parse input declaration: input name: "description"
   */
  function parseInput(baseIndent) {
    const line = advance();
    const trimmed = line.trim();
    const lineNum = i; // line number of NEXT line, but we want current
    const lineNum_ = i; // backup

    // input name: "value"
    const match = trimmed.match(/^input\s+(\w+):\s*(.*)$/);
    if (!match) {
      errors.push(`Error at ${filename}:${i}: invalid input declaration: ${trimmed}`);
      return null;
    }

    const [, name, rest] = match;
    return {
      type: 'InputDeclaration',
      name,
      description: rest.startsWith('"') || rest.startsWith("'") ? parseValue(rest) : null,
      defaultValue: rest.startsWith('"') || rest.startsWith("'") ? null : parseValue(rest),
      line: i,
    };
  }

  /**
   * Parse a session statement
   */
  function parseSession(line) {
    const trimmed = line.trim();
    const node = {
      type: 'SessionStatement',
      name: null,
      prompt: null,
      agentRef: null,
      props: {},
      vars: [],
      line: i,
    };

    // session "prompt" - simple form
    const simpleMatch = trimmed.match(/^session\s+"([^"]+)"$/);
    if (simpleMatch) {
      node.prompt = simpleMatch[1];
      node.vars.push(...extractVars(node.prompt));
      return node;
    }

    // session: agentName - short form
    const shortMatch = trimmed.match(/^session:\s*([\w-]+)$/);
    if (shortMatch) {
      node.agentRef = shortMatch[1];
      // Collect children at baseIndent + 1
      i++; // skip session line
      while (i < lines.length && (lines[i].trim() === '' || lines[i].trim().startsWith('#'))) {
        i++;
      }
      const { props, endIdx } = parseProperties(indentLevel(line), i);
      if (Object.keys(props).length > 0) {
        node.props = props;
      }
      i = endIdx;
      return node;
    }

    // session name: agentName
    const namedMatch = trimmed.match(/^session\s+([\w-]+):\s*([\w-]+)$/);
    if (namedMatch) {
      node.name = namedMatch[1];
      node.agentRef = namedMatch[2];
      return node;
    }

    // session name: "prompt"
    const promptMatch = trimmed.match(/^session\s+(\w+):\s*"(.*)"$/);
    if (promptMatch) {
      node.name = promptMatch[1];
      node.prompt = promptMatch[2];
      node.vars.push(...extractVars(node.prompt));
      return node;
    }

    // session name: - no value yet
    const justNameMatch = trimmed.match(/^session\s+([\w-]+):$/);
    if (justNameMatch) {
      node.name = justNameMatch[1];
      // Collect children at baseIndent + 1
      i++; // skip session line
      while (i < lines.length && (lines[i].trim() === '' || lines[i].trim().startsWith('#'))) {
        i++;
      }
      const { props, endIdx } = parseProperties(indentLevel(line), i);
      if (Object.keys(props).length > 0) {
        node.props = props;
      }
      i = endIdx;
      return node;
    }

    errors.push(`Error at ${filename}:${i}: invalid session: ${trimmed}`);
    return node;
  }

  /**
   * Parse an agent definition
   */
  function parseAgent(line, baseIndent) {
    const trimmed = line.trim();
    const node = {
      type: 'AgentDefinition',
      name: null,
      props: {},
      vars: [],
      line: i,
    };

    // agent name:
    const nameMatch = trimmed.match(/^agent\s+([\w-]+):$/);
    if (!nameMatch) {
      errors.push(`Error at ${filename}:${i}: invalid agent: ${trimmed}`);
      return node;
    }

    node.name = nameMatch[1];

    // Collect properties at baseIndent or deeper (start from next line)
    i++; // skip agent line
    while (i < lines.length && (lines[i].trim() === '' || lines[i].trim().startsWith('#'))) {
      i++;
    }
    const { props, endIdx } = parseProperties(baseIndent, i);
    node.props = props;
    i = endIdx;
    for (const [key, value] of Object.entries(props)) {
      if (typeof value === 'string') {
        node.vars.push(...extractVars(value));
      }
    }

    return node;
  }

  /**
   * Parse a let binding
   */
  function parseLet(line, baseIndent) {
    const trimmed = line.trim();
    const node = {
      type: 'LetBinding',
      name: null,
      value: null,
      line: i,
    };

    // let name = session "..."
    const match = trimmed.match(/^let\s+(\w+)\s*=\s*(.+)$/);
    if (!match) {
      errors.push(`Error at ${filename}:${i}: invalid let binding: ${trimmed}`);
      return node;
    }

    node.name = match[1];
    const rest = match[2].trim();

    if (rest.startsWith('session')) {
      node.value = parseSession('session ' + rest.slice(7).trim());
    } else if (rest.startsWith('agent')) {
      node.value = parseAgent('agent ' + rest.slice(5), baseIndent);
    } else {
      node.value = parseValue(rest);
    }

    return node;
  }

  /**
   * Parse a parallel block
   */
  function parseParallel(baseIndent) {
    const node = {
      type: 'ParallelBlock',
      children: [],
      line: i,
    };

    // Skip the parallel: line and any blank lines after it
    i++;
    while (i < lines.length && (lines[i].trim() === '' || lines[i].trim().startsWith('#'))) {
      i++;
    }

    // Collect children at baseIndent + 1
    while (i < lines.length) {
      const line = lines[i];
      const trimmed = line.trim();

      if (!trimmed || trimmed.startsWith('#')) { i++; continue; }

      const lineIndent = indentLevel(line);

      if (lineIndent < baseIndent) {
        // Dedent
        break;
      }

      if (lineIndent === baseIndent) {
        // Check for else/elif/catch/finally at same level
        if (/^(elif|else|catch|finally)\s*(:|$)/.test(trimmed)) {
          break;
        }
        break;
      }

      // lineIndent > baseIndent - child content
      if (trimmed.startsWith('let')) {
        node.children.push(parseLet(line, lineIndent));
      } else if (trimmed.startsWith('session')) {
        node.children.push(parseSession(line));
      } else if (trimmed.startsWith('parallel')) {
        node.children.push(parseParallel(lineIndent));
      } else if (trimmed.startsWith('for ')) {
        node.children.push(parseFor(lineIndent));
      } else if (trimmed.startsWith('if ')) {
        node.children.push(parseIf(lineIndent));
      } else {
        // Named result: name = session "..."
        const namedMatch = trimmed.match(/^([^\s=]+)\s*=\s*(.+)$/);
        if (namedMatch) {
          const namedNode = {
            type: 'NamedResult',
            name: namedMatch[1],
            value: null,
            line: i,
          };
          const rest = namedMatch[2].trim();
          if (rest.startsWith('session')) {
            namedNode.value = parseSession('session ' + rest.slice(7));
          }
          node.children.push(namedNode);
        } else {
          i++;
        }
      }
      i++;
    }

    return node;
  }

  /**
   * Parse a for-each block
   */
  function parseFor(baseIndent) {
    const line = lines[i];
    const trimmed = line.trim();
    const node = {
      type: 'ForEachBlock',
      variable: null,
      indexVar: null,
      items: null,
      children: [],
      line: i,
    };

    // for item in items:
    const match = trimmed.match(/^for\s+(\w+)\s*(?:,\s*(\w+))?\s+in\s+(.+):$/);
    if (!match) {
      errors.push(`Error at ${filename}:${i}: invalid for: ${trimmed}`);
      return node;
    }

    node.variable = match[1];
    node.indexVar = match[2] || null;
    node.items = match[3];
    i++;

    // Collect children at baseIndent + 1
    while (i < lines.length) {
      const childLine = lines[i];
      const childTrimmed = childLine.trim();

      if (!childTrimmed || childTrimmed.startsWith('#')) { i++; continue; }

      const lineIndent = indentLevel(childLine);
      if (lineIndent <= baseIndent) break;

      if (childTrimmed.startsWith('session')) {
        node.children.push(parseSession(childLine));
      } else if (childTrimmed.startsWith('let')) {
        node.children.push(parseLet(childLine, lineIndent));
      } else if (childTrimmed.startsWith('if ')) {
        node.children.push(parseIf(lineIndent));
      } else if (childTrimmed.startsWith('for ')) {
        node.children.push(parseFor(lineIndent));
      } else if (childTrimmed.startsWith('parallel')) {
        node.children.push(parseParallel(lineIndent));
      } else {
        break;
      }
      i++;
    }

    return node;
  }

  /**
   * Parse an if block
   */
  function parseIf(baseIndent) {
    const line = lines[i];
    const trimmed = line.trim();
    const node = {
      type: 'IfBlock',
      condition: '',
      vars: [],
      thenChildren: [],
      elseIfBlocks: [],
      elseChildren: [],
      line: i,
    };

    // if condition:
    const match = trimmed.match(/^if\s+(.+):$/);
    if (!match) {
      errors.push(`Error at ${filename}:${i}: invalid if: ${trimmed}`);
      return node;
    }

    node.condition = match[1];
    node.vars.push(...extractVars(node.condition));
    i++;

    // Collect then children
    while (i < lines.length) {
      const childLine = lines[i];
      const childTrimmed = childLine.trim();

      if (!childTrimmed || childTrimmed.startsWith('#')) { i++; continue; }

      const lineIndent = indentLevel(childLine);
      if (lineIndent <= baseIndent) break;

      if (lineIndent === baseIndent + 1) {
        if (childTrimmed.startsWith('elif')) {
          // elif handling - push current then and start elif
          break;
        } else if (childTrimmed.startsWith('else')) {
          break;
        } else if (childTrimmed.startsWith('session')) {
          node.thenChildren.push(parseSession(childLine));
        } else if (childTrimmed.startsWith('let')) {
          node.thenChildren.push(parseLet(childLine, lineIndent));
        } else if (childTrimmed.startsWith('parallel')) {
          node.thenChildren.push(parseParallel(lineIndent));
        } else if (childTrimmed.startsWith('for ')) {
          node.thenChildren.push(parseFor(lineIndent));
        } else if (childTrimmed.startsWith('if ')) {
          node.thenChildren.push(parseIf(lineIndent));
        } else {
          i++;
        }
        i++; // Advance after processing child
      } else if (lineIndent <= baseIndent) {
        break;
      } else {
        i++;
      }
    }

    // Handle elif/else
    while (i < lines.length) {
      const childLine = lines[i];
      const childTrimmed = childLine.trim();

      if (!childTrimmed || childTrimmed.startsWith('#')) { i++; continue; }

      const lineIndent = indentLevel(childLine);
      if (lineIndent < baseIndent) break;

      if (childTrimmed.startsWith('elif')) {
        const elifMatch = childTrimmed.match(/^elif\s+(.+):$/);
        if (elifMatch) {
          const elifNode = {
            type: 'ElseIf',
            condition: elifMatch[1],
            vars: extractVars(elifMatch[1]),
            children: [],
            line: i,
          };
          i++;

          while (i < lines.length) {
            const nextLine = lines[i];
            const nextTrimmed = nextLine.trim();
            if (!nextTrimmed || nextTrimmed.startsWith('#')) { i++; continue; }
            if (indentLevel(nextLine) <= baseIndent) break;

            if (nextTrimmed.startsWith('session')) {
              elifNode.children.push(parseSession(nextLine));
            } else if (nextTrimmed.startsWith('elif') || nextTrimmed.startsWith('else')) {
              break;
            } else {
              i++;
            }
          }

          node.elseIfBlocks.push(elifNode);
        } else {
          i++;
        }
      } else if (childTrimmed.startsWith('else')) {
        i++;
        while (i < lines.length) {
          const nextLine = lines[i];
          const nextTrimmed = nextLine.trim();
          if (!nextTrimmed || nextTrimmed.startsWith('#')) { i++; continue; }
          if (indentLevel(nextLine) <= baseIndent) break;

          if (nextTrimmed.startsWith('session')) {
            node.elseChildren.push(parseSession(nextLine));
          } else if (nextTrimmed.startsWith('elif')) {
            break;
          } else {
            i++;
          }
        }
      } else {
        break;
      }
    }

    return node;
  }

  /**
   * Parse a repeat block
   */
  function parseRepeat(baseIndent) {
    const line = lines[i];
    const trimmed = line.trim();
    const node = {
      type: 'RepeatBlock',
      count: null,
      indexVar: null,
      children: [],
      line: i,
    };

    // repeat N:
    const match = trimmed.match(/^repeat\s+(\d+)\s*(?:as\s+(\w+))?:$/);
    if (!match) {
      errors.push(`Error at ${filename}:${i}: invalid repeat: ${trimmed}`);
      return node;
    }

    node.count = parseInt(match[1], 10);
    node.indexVar = match[2] || null;
    i++;

    while (i < lines.length) {
      const childLine = lines[i];
      const childTrimmed = childLine.trim();

      if (!childTrimmed || childTrimmed.startsWith('#')) { i++; continue; }

      const lineIndent = indentLevel(childLine);
      if (lineIndent <= baseIndent) break;

      if (childTrimmed.startsWith('session')) {
        node.children.push(parseSession(childLine));
      } else if (childTrimmed.startsWith('let')) {
        node.children.push(parseLet(childLine, lineIndent));
      } else {
        i++;
      }
    }

    return node;
  }

  /**
   * Parse a try block
   */
  function parseTry(baseIndent) {
    const line = lines[i];
    const trimmed = line.trim();
    const node = {
      type: 'TryBlock',
      tryChildren: [],
      catchChildren: [],
      finallyChildren: [],
      line: i,
    };

    if (!trimmed.startsWith('try')) {
      errors.push(`Error at ${filename}:${i}: invalid try: ${trimmed}`);
      return node;
    }
    i++;

    // Try children
    while (i < lines.length) {
      const childLine = lines[i];
      const childTrimmed = childLine.trim();

      if (!childTrimmed || childTrimmed.startsWith('#')) { i++; continue; }

      const lineIndent = indentLevel(childLine);
      if (lineIndent <= baseIndent) break;

      if (childTrimmed.startsWith('catch')) {
        break;
      } else if (childTrimmed.startsWith('finally')) {
        break;
      } else if (childTrimmed.startsWith('session')) {
        node.tryChildren.push(parseSession(childLine));
      } else if (childTrimmed.startsWith('let')) {
        node.tryChildren.push(parseLet(childLine, lineIndent));
      } else {
        i++;
      }
    }

    // Catch block
    while (i < lines.length) {
      const childLine = lines[i];
      const childTrimmed = childLine.trim();

      if (!childTrimmed || childTrimmed.startsWith('#')) { i++; continue; }

      const lineIndent = indentLevel(childLine);
      if (lineIndent < baseIndent) break;

      if (childTrimmed.startsWith('finally')) {
        break;
      } else if (childTrimmed.startsWith('catch')) {
        i++;
        while (i < lines.length) {
          const nextLine = lines[i];
          const nextTrimmed = nextLine.trim();
          if (!nextTrimmed || nextTrimmed.startsWith('#')) { i++; continue; }
          if (indentLevel(nextLine) <= baseIndent) break;

          if (nextTrimmed.startsWith('session')) {
            node.catchChildren.push(parseSession(nextLine));
          } else if (nextTrimmed.startsWith('finally')) {
            break;
          } else {
            i++;
          }
        }
      } else {
        i++;
      }
    }

    // Finally block
    while (i < lines.length) {
      const childLine = lines[i];
      const childTrimmed = childLine.trim();

      if (!childTrimmed || childTrimmed.startsWith('#')) { i++; continue; }

      const lineIndent = indentLevel(childLine);
      if (lineIndent < baseIndent) break;

      if (childTrimmed.startsWith('finally')) {
        i++;
        while (i < lines.length) {
          const nextLine = lines[i];
          const nextTrimmed = nextLine.trim();
          if (!nextTrimmed || nextTrimmed.startsWith('#')) { i++; continue; }
          if (indentLevel(nextLine) <= baseIndent) break;

          if (nextTrimmed.startsWith('session')) {
            node.finallyChildren.push(parseSession(nextLine));
          } else {
            i++;
          }
        }
      } else {
        i++;
      }
    }

    return node;
  }

  // ─── Main parsing loop ────────────────────────────────────────────────────────

  const root = {
    type: 'Root',
    children: [],
    line: 0,
  };

  skipBlankLines();

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith('#')) {
      i++;
      continue;
    }

    const baseIndent = indentLevel(line);

    if (trimmed.startsWith('input ')) {
      root.children.push(parseInput(baseIndent));
    } else if (trimmed.startsWith('let ')) {
      root.children.push(parseLet(line, baseIndent));
    } else if (trimmed.startsWith('session')) {
      root.children.push(parseSession(line));
      // Don't i++ for shortMatch (session: name) and justNameMatch (session name:) forms
      // since parseSession already advances i internally to consume children
      if (!trimmed.match(/^session:\s*[\w-]+$/) && !trimmed.match(/^session\s+[\w-]+:$/)) {
        i++;
      }
    } else if (trimmed.startsWith('agent ')) {
      root.children.push(parseAgent(line, baseIndent));
    } else if (trimmed.startsWith('parallel')) {
      root.children.push(parseParallel(baseIndent));
    } else if (trimmed.startsWith('for ')) {
      root.children.push(parseFor(baseIndent));
    } else if (trimmed.startsWith('if ')) {
      root.children.push(parseIf(baseIndent));
    } else if (trimmed.startsWith('repeat ')) {
      root.children.push(parseRepeat(baseIndent));
    } else if (trimmed.startsWith('try')) {
      root.children.push(parseTry(baseIndent));
    } else {
      errors.push(`Error at ${filename}:${i}: unexpected statement: ${trimmed}`);
      i++;
    }

    skipBlankLines();
  }

  return { ast: root, errors };
}

/**
 * Collect all variable references from an AST.
 * @param {object} ast - Root AST node
 * @returns {object[]} Array of {name, line} objects
 */
function collectVars(ast) {
  const vars = [];

  function walk(n) {
    if (!n || typeof n !== 'object') return;

    if (n.vars && Array.isArray(n.vars)) {
      for (const v of n.vars) {
        // "var", "var.sub", "var[0]" — extract base name
        const baseName = v.split('.')[0].split('[')[0];
        vars.push({ name: baseName, fullVar: v, line: n.line });
      }
    }

    // Walk children
    const childKeys = ['children', 'thenChildren', 'elseChildren', 'elseIfBlocks',
                      'tryChildren', 'catchChildren', 'finallyChildren'];
    for (const key of childKeys) {
      if (Array.isArray(n[key])) {
        n[key].forEach(walk);
      }
    }

    // Walk other object properties
    for (const key of Object.keys(n)) {
      if (childKeys.includes(key)) continue;
      if (Array.isArray(n[key])) {
        n[key].forEach(walk);
      } else if (n[key] && typeof n[key] === 'object') {
        walk(n[key]);
      }
    }
  }

  walk(ast);
  return vars;
}

/**
 * Collect all defined variables from an AST.
 * @param {object} ast - Root AST node
 * @returns {object[]} Array of {name, line} objects
 */
function collectDefinedVars(ast) {
  const defined = [];

  function walk(n) {
    if (!n || typeof n !== 'object') return;

    // InputDeclaration defines n.name
    if (n.type === 'InputDeclaration') {
      defined.push({ name: n.name, line: n.line });
    }

    // NamedResult defines n.name
    if (n.type === 'NamedResult') {
      defined.push({ name: n.name, line: n.line });
    }

    // LetBinding defines n.name
    if (n.type === 'LetBinding') {
      defined.push({ name: n.name, line: n.line });
    }

    // ForEachBlock defines n.variable (and n.indexVar if present)
    if (n.type === 'ForEachBlock') {
      if (n.variable) {
        defined.push({ name: n.variable, line: n.line });
      }
      if (n.indexVar) {
        defined.push({ name: n.indexVar, line: n.line });
      }
    }

    // RepeatBlock defines n.indexVar if present
    if (n.type === 'RepeatBlock' && n.indexVar) {
      defined.push({ name: n.indexVar, line: n.line });
    }

    // Walk children
    const childKeys = ['children', 'thenChildren', 'elseChildren', 'elseIfBlocks',
                      'tryChildren', 'catchChildren', 'finallyChildren'];
    for (const key of childKeys) {
      if (Array.isArray(n[key])) {
        n[key].forEach(walk);
      }
    }

    // Walk other object properties
    for (const key of Object.keys(n)) {
      if (childKeys.includes(key)) continue;
      if (Array.isArray(n[key])) {
        n[key].forEach(walk);
      } else if (n[key] && typeof n[key] === 'object') {
        walk(n[key]);
      }
    }
  }

  walk(ast);
  return defined;
}

/**
 * Collect all skill references from an AST.
 * Skill references are agent names used in session statements.
 * @param {object} ast - Root AST node
 * @returns {object[]} Array of {skillName, line} objects
 */
function collectSkillRefs(ast) {
  const refs = [];

  function walk(n) {
    if (!n || typeof n !== 'object') return;

    // SessionStatement with agentRef is a skill reference
    if (n.type === 'SessionStatement' && n.agentRef) {
      refs.push({ skillName: n.agentRef, line: n.line });
    }

    // AgentDefinition has name but is not a skill reference
    // (it's defining an agent, not using one)

    // Walk children
    const childKeys = ['children', 'thenChildren', 'elseChildren', 'elseIfBlocks',
                      'tryChildren', 'catchChildren', 'finallyChildren'];
    for (const key of childKeys) {
      if (Array.isArray(n[key])) {
        n[key].forEach(walk);
      }
    }

    // Walk other object properties
    for (const key of Object.keys(n)) {
      if (childKeys.includes(key)) continue;
      if (Array.isArray(n[key])) {
        n[key].forEach(walk);
      } else if (n[key] && typeof n[key] === 'object') {
        walk(n[key]);
      }
    }
  }

  walk(ast);
  return refs;
}

module.exports = { parseFile, parse, collectVars, collectDefinedVars, collectSkillRefs };
