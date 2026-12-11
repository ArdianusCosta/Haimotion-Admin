import { useEffect } from 'react'
import { Filter, Search } from 'lucide-react'
import { AssigneePicker } from '@/components/ui/assignee-picker'
import { useKanban } from './kanban-provider'

export function KanbanHeader() {
  const { 
    searchQuery, setSearchQuery, 
    filterAssignees, setFilterAssignees, 
    showFilterDropdown, setShowFilterDropdown,
    users 
  } = useKanban()

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      const target = e.target as Element;
      if (!target.closest('.filter-dropdown-container')) {
        setShowFilterDropdown(false)
      }
    }
    window.addEventListener('click', handleClick)
    return () => window.removeEventListener('click', handleClick)
  }, [setShowFilterDropdown])

  return (
    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
      <div>
        <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
          <span>Apps</span><span>/</span><span className="text-foreground">Kanban</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight">Project Board</h1>
        <p className="mt-1 text-sm leading-6 text-muted-foreground">Manage tasks, track progress, and collaborate with your team.</p>
      </div>
      
      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 sm:w-64 focus-within:ring-1 focus-within:ring-ring">
          <Search className="size-4 text-muted-foreground shrink-0" />
          <input 
            placeholder="Search tasks..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-transparent text-sm outline-none" 
          />
        </div>
        <div className="flex gap-2">
          <div className="relative filter-dropdown-container">
            <button 
              onClick={() => setShowFilterDropdown(!showFilterDropdown)}
              className={`flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-sm hover:bg-muted ${filterAssignees.length > 0 ? 'border-primary text-primary bg-primary/5' : ''}`}
            >
              <Filter className="size-4" /> 
              Filter {filterAssignees.length > 0 && `(${filterAssignees.length})`}
            </button>
            
            {showFilterDropdown && (
              <div className="absolute right-0 top-full z-50 mt-1 w-72 rounded-md border border-border bg-popover p-2.5 shadow-md animate-in fade-in zoom-in-95">
                <h4 className="mb-2 text-xs font-semibold text-muted-foreground px-1">Filter by Assignee</h4>
                <AssigneePicker
                  users={users || []}
                  selectedIds={filterAssignees}
                  onChange={setFilterAssignees}
                  searchPlaceholder="Cari assignee..."
                  maxHeightClass="max-h-48"
                  showSelectedChips={false}
                />
                {filterAssignees.length > 0 && (
                  <button 
                    type="button"
                    onClick={() => setFilterAssignees([])}
                    className="mt-2 w-full rounded-sm bg-muted px-2 py-1.5 text-xs font-medium hover:bg-destructive/10 hover:text-destructive"
                  >
                    Clear Filters
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
