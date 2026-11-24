import express from 'express'
import { aiKnowledgeService } from '../services/aiKnowledgeService.js'

const router = express.Router()

// ============================================================================
// Model Context Protocol (MCP) HTTP JSON-RPC 2.0 Endpoint
// POST /api/mcp
// Supports: initialize, ping, tools/list, tools/call
// ============================================================================

router.post('/', async (req, res) => {
  const body = req.body || {}
  const { jsonrpc, id, method, params } = body

  // Standard JSON-RPC validation
  if (jsonrpc !== '2.0' && !method) {
    return res.status(400).json({
      jsonrpc: '2.0',
      id: id || null,
      error: {
        code: -32600,
        message: 'Invalid Request: Expected JSON-RPC 2.0 format with "jsonrpc", "id", and "method".'
      }
    })
  }

  const reqId = id !== undefined ? id : 1

  try {
    switch (method) {
      case 'initialize': {
        return res.json({
          jsonrpc: '2.0',
          id: reqId,
          result: {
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
          }
        })
      }

      case 'ping': {
        return res.json({
          jsonrpc: '2.0',
          id: reqId,
          result: { status: 'pong', timestamp: new Date().toISOString() }
        })
      }

      case 'tools/list': {
        const tools = aiKnowledgeService.getMcpToolDefinitions()
        return res.json({
          jsonrpc: '2.0',
          id: reqId,
          result: {
            tools
          }
        })
      }

      case 'tools/call': {
        const toolName = params?.name
        const toolArgs = params?.arguments || {}

        if (!toolName) {
          return res.status(400).json({
            jsonrpc: '2.0',
            id: reqId,
            error: {
              code: -32602,
              message: 'Invalid params: "name" is required for tools/call'
            }
          })
        }

        const result = await aiKnowledgeService.executeMcpTool(toolName, toolArgs)
        return res.json({
          jsonrpc: '2.0',
          id: reqId,
          result
        })
      }

      default: {
        return res.status(404).json({
          jsonrpc: '2.0',
          id: reqId,
          error: {
            code: -32601,
            message: `Method not found: "${method}". Supported methods: initialize, ping, tools/list, tools/call.`
          }
        })
      }
    }
  } catch (err) {
    console.error('[MCP HTTP Endpoint] Internal error:', err)
    return res.status(500).json({
      jsonrpc: '2.0',
      id: reqId,
      error: {
        code: -32603,
        message: err.message || 'Internal JSON-RPC error'
      }
    })
  }
})

// Also provide GET /api/mcp for diagnostic health and tool schema preview in browser
router.get('/', (req, res) => {
  const tools = aiKnowledgeService.getMcpToolDefinitions()
  res.json({
    status: 'online',
    serverName: 'ashirwad-enterprises-mcp-server',
    version: '1.0.0',
    protocol: 'Model Context Protocol (JSON-RPC 2.0)',
    transport: 'HTTP POST /api/mcp and stdio (pepsico/backend/mcp/ashirwad-mcp.js)',
    supportedMethods: ['initialize', 'ping', 'tools/list', 'tools/call'],
    availableToolsCount: tools.length,
    tools
  })
})

export default router
