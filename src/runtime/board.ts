export interface BoardFrame {
  url: string
  label?: string
}

export interface BoardDefinition {
  name: string
  description?: string
  frames: BoardFrame[]
}

export function defineBoard(board: BoardDefinition): BoardDefinition {
  return board
}
