import { NextRequest, NextResponse } from "next/server"
import { getAuthenticatedUser } from "../../middleware/api-auth"
import { getAdapter } from "../../adapters"
import { getAuthConfig } from "../../config"
import type { AuthSession } from "../../types"

export async function GET(request: NextRequest) {
  try {
    const user = await getAuthenticatedUser()

    if (!user) {
      return NextResponse.json({ session: null })
    }

    const config = getAuthConfig()
    const adapter = getAdapter()

    // Build session object
    const session: AuthSession = {
      user,
      currentWorkspace: null,
      currentRole: null,
      workspaces: [],
    }

    // Fetch workspaces if enabled
    if (config.workspace?.enabled && adapter.getUserWorkspaces) {
      try {
        const workspaces = await adapter.getUserWorkspaces(user.id)
        session.workspaces = workspaces

        // Get current workspace from header or first workspace
        const workspaceId = request.headers.get("X-Workspace-Id")
        
        if (workspaceId) {
          const found = workspaces.find((w) => w.workspace.id === workspaceId)
          if (found) {
            session.currentWorkspace = found.workspace
            session.currentRole = found.role
          }
        } else if (workspaces.length > 0) {
          session.currentWorkspace = workspaces[0].workspace
          session.currentRole = workspaces[0].role
        }
      } catch (error) {
        console.error("Failed to fetch workspaces:", error)
      }
    }

    return NextResponse.json({ session })
  } catch (error) {
    console.error("Session error:", error)
    return NextResponse.json({ session: null })
  }
}
