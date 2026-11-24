#!/usr/bin/env node

/**
 * Standalone Stdio Model Context Protocol (MCP) Server
 * For Ashirwad Enterprises Central Distribution Pvt. Ltd.
 *
 * Compatible with Claude Desktop, Cursor, and any MCP-compliant tool runner.
 * Usage in claude_desktop_config.json:
 * {
 *   "mcpServers": {
 *     "ashirwad-enterprises": {
 *       "command": "node",
 *       "args": ["<path-to>/pepsico/backend/mcp/ashirwad-mcp.js"]
 *     }
 *   }
 * }
 */

import readline from 'readline'
import { aiKnowledgeService } from '../services/aiKnowledgeService.js'

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
  terminal: false
})

function sendResponse(id, result, error = null) {
  const resp = {
    jsonrpc: '2.0',
    id: id !== undefined ? id : null
  }
  if (error) {
    resp.error = error
  } else {
    resp.result = result
  }
  process.stdout.write(JSON.stringify(resp) + '\n')
}

rl.on('line', async (line) => {
  const trimmed = line.trim()
  if (!trimmed) return

  let message
  try {
    message = JSON.parse(trimmed)
  } catch (err) {
    sendResponse(null, null, {
      code: -32700,
      message: 'Parse error: Invalid JSON'
    })
    return
  }

  const { id, method, params } = message

  try {
    switch (method) {
      case 'initialize': {
        sendResponse(id, {
          protocolVersion: '2024-11-05',
          capabilities: {
            tools: {
              listChanged: false
            }
          },
          serverInfo: {
            name: 'ashirwad-enterprises-mcp-server',
            version: '1.0.0',
            description: 'Official verified Model Context Protocol server for Ashirwad Enterprises Central Distribution Pvt. Ltd.'
          }
        })
        break
      }

      case 'notifications/initialized': {
        // Notification, no response required
        break
      }

      case 'ping': {
        sendResponse(id, { status: 'pong', timestamp: new Date().toISOString() })
        break
      }

      case 'tools/list': {
        const tools = aiKnowledgeService.getMcpToolDefinitions()
        sendResponse(id, { tools })
        break
      }

      case 'tools/call': {
        const toolName = params?.name
        const toolArgs = params?.arguments || {}

        if (!toolName) {
          sendResponse(id, null, {
            code: -32602,
            message: 'Invalid params: "name" is required for tools/call'
          })
          return
        }

        const result = await aiKnowledgeService.executeMcpTool(toolName, toolArgs)
        sendResponse(id, result)
        break
      }

      default: {
        sendResponse(id, null, {
          code: -32601,
          message: `Method not found: "${method}"`
        })
        break
      }
    }
  } catch (err) {
    sendResponse(id, null, {
      code: -32603,
      message: err.message || 'Internal error'
    })
  }
})

process.stderr.write('[Ashirwad MCP Server] Started stdio transport successfully.\n')
