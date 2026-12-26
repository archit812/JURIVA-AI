// Bundle the editor locally so the desktop app never loads code from a CDN.
export {Schema} from 'prosemirror-model'
export {EditorState,TextSelection} from 'prosemirror-state'
export {EditorView} from 'prosemirror-view'
export {history,undo,redo} from 'prosemirror-history'
export {baseKeymap,toggleMark,setBlockType} from 'prosemirror-commands'
export {wrapInList,splitListItem,liftListItem,sinkListItem} from 'prosemirror-schema-list'
export {tableNodes,tableEditing,addRowAfter,addColumnAfter,deleteRow,deleteColumn,deleteTable,goToNextCell} from 'prosemirror-tables'
export {keymap} from 'prosemirror-keymap'
