// Reduce structured tool metadata to a display hint. Never expose tool input,
// reasoning content, filenames or command output through this channel.
export function toolStage(name,command){
 const tool=typeof name==='string'?name.toLowerCase().split(/[./:]/).at(-1):''
 if(['apply_patch','filechange','patch_apply_begin','edit','write','write_file','multiedit','replace'].includes(tool))return 'code'
 if(['image_generation_begin','imagegeneration','image_gen__imagegen','generate_image','image_generation'].includes(tool))return 'image'
 if(['read','read_file','view_image','search','websearch','glob','grep','web_search_begin'].includes(tool))return 'read'
 if(['commandexecution','exec_command','exec_command_begin','shell','shell_command','execute','bash','terminal'].includes(tool)){
  const cmd=(Array.isArray(command)?command.join(' '):typeof command==='string'?command:'').slice(0,2048)
  // Match the executable at a command boundary, never prose in a prompt.
  if(/(?:^|[;&|\n]|\s-(?:command|c)\s+)\s*['"]?(?:npm\s+(?:run\s+)?test|(?:pnpm|yarn|bun|cargo|go|dotnet)\s+test|node\s+--test|(?:python3?\s+-m\s+)?(?:pytest|unittest)|(?:npx\s+)?(?:jest|vitest|playwright\s+test))(?=$|[\s:'";&|])/i.test(cmd))return 'test'
  return 'terminal'
 }
 return 'work'
}
export function itemStage(item){
 if(!item)return
 const type=item.type
 if(type==='reasoning'||type==='agent_reasoning'||type==='agent_thought_chunk')return 'think'
 if(type==='agentMessage'||type==='agent_message'||type==='message'&&item.role==='assistant')return 'reply'
 // Newer Codex rollouts wrap calls in an exec tool. Match only a direct
 // call and literal, bounded arguments. Never run or log the script.
 if(type==='custom_tool_call'&&item.name==='exec'&&typeof item.input==='string'){
  const body=item.input.slice(0,4096)
  const call=body.match(/^\s*(?:\/\/ @exec:[^\n]*\n\s*)?(?:text\(\s*|(?:const|let|var)\s+\w+\s*=\s*)?await\s+tools\.(\w+)\s*\(/)
  if(!call)return 'work'
  const cmd=body.slice(call[0].length).match(/^\s*\{\s*["']?cmd["']?\s*:\s*(["'`])([^"'\x60\r\n]{1,2048})\1/)
  return toolStage(call[1],cmd?.[2])
 }
 if(type==='function_call'||type==='custom_tool_call'){
  let args
  if(typeof item.arguments==='string'&&item.arguments.length<8192)try{args=JSON.parse(item.arguments)}catch{}
  return toolStage(item.name,args?.cmd??args?.command)
 }
 if(['task_started','turn_aborted','task_complete','turn_failed','user_message','function_call_output','custom_tool_call_output','exec_command_end','patch_apply_end','web_search_end'].includes(type))return 'work'
 if(type==='image_generation_call'||type==='image_generation_end')return 'review'
 if(['fileChange','commandExecution','imageGeneration','webSearch','exec_command_begin','image_generation_begin','patch_apply_begin','web_search_begin'].includes(type))return toolStage(type,item.command)
 if(type==='mcpToolCall'||type==='dynamicToolCall')return toolStage(item.tool,item.arguments?.cmd)
}
