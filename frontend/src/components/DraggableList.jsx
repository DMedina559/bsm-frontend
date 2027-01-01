import React from "react";
import {
  DndContext,
  closestCenter,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import "./DraggableList.css";

const defaultGetItemId = (item) => item?.id ?? item?.uuid;
const defaultGetItemLabel = (item, index) => item?.name || `Item ${index + 1}`;

const SortableItem = ({
  id,
  index,
  total,
  label,
  disabled,
  showMoveButtons,
  onMove,
  children,
  itemClassName,
}) => {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id,
    disabled,
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const canMoveUp = !disabled && index > 0;
  const canMoveDown = !disabled && index < total - 1;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`sortable-item ${isDragging ? "is-dragging" : ""} ${itemClassName || ""}`.trim()}
    >
      <div
        className={`sortable-item-controls ${showMoveButtons ? "" : "is-handle-only"}`.trim()}
      >
        {showMoveButtons && (
          <button
            type="button"
            className="sortable-move-button"
            onClick={() => onMove(index, index - 1)}
            disabled={!canMoveUp}
            aria-label={`Move ${label} up`}
            title={
              canMoveUp ? `Move ${label} up` : "Already at highest priority"
            }
          >
            <ArrowUp size={15} aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          {...attributes}
          {...(disabled ? {} : listeners)}
          disabled={disabled}
          aria-label={`Drag ${label} to reorder`}
          title={
            disabled
              ? "Reordering is currently disabled"
              : "Drag to reorder (or press Space then Arrow keys)"
          }
          className="drag-handle"
        >
          <GripVertical size={17} aria-hidden="true" />
        </button>
        {showMoveButtons && (
          <button
            type="button"
            className="sortable-move-button"
            onClick={() => onMove(index, index + 1)}
            disabled={!canMoveDown}
            aria-label={`Move ${label} down`}
            title={
              canMoveDown ? `Move ${label} down` : "Already at lowest priority"
            }
          >
            <ArrowDown size={15} aria-hidden="true" />
          </button>
        )}
      </div>
      <div className="sortable-item-content">{children}</div>
    </div>
  );
};

const DraggableList = ({
  items,
  onReorder,
  renderItem,
  className,
  itemClassName,
  disabled = false,
  showMoveButtons = true,
  getItemId = defaultGetItemId,
  getItemLabel = defaultGetItemLabel,
}) => {
  const sensors = useSensors(
    useSensor(MouseSensor, {
      activationConstraint: {
        distance: 6,
      },
    }),
    useSensor(TouchSensor, {
      activationConstraint: {
        delay: 180,
        tolerance: 6,
      },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

  const handleMove = (fromIndex, toIndex) => {
    if (
      disabled ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= items.length ||
      toIndex >= items.length
    ) {
      return;
    }
    onReorder?.(arrayMove(items, fromIndex, toIndex));
  };

  const handleDragEnd = (event) => {
    if (disabled) return;
    const { active, over } = event;
    if (over && active.id !== over.id) {
      const oldIndex = items.findIndex((item) => getItemId(item) === active.id);
      const newIndex = items.findIndex((item) => getItemId(item) === over.id);
      if (oldIndex < 0 || newIndex < 0) return;
      onReorder?.(arrayMove(items, oldIndex, newIndex));
    }
  };

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
    >
      <SortableContext
        items={items.map((item) => getItemId(item))}
        strategy={verticalListSortingStrategy}
      >
        <div className={`draggable-list ${className || ""}`.trim()}>
          {items.map((item, index) => {
            const id = getItemId(item);
            const label = getItemLabel(item, index);
            return (
              <SortableItem
                key={id}
                id={id}
                index={index}
                total={items.length}
                label={label}
                disabled={disabled}
                showMoveButtons={showMoveButtons}
                onMove={handleMove}
                itemClassName={itemClassName}
              >
                {renderItem(item, index, {
                  moveUp: () => handleMove(index, index - 1),
                  moveDown: () => handleMove(index, index + 1),
                  moveToTop: () => handleMove(index, 0),
                  moveToBottom: () => handleMove(index, items.length - 1),
                  isFirst: index === 0,
                  isLast: index === items.length - 1,
                  disabled,
                })}
              </SortableItem>
            );
          })}
        </div>
      </SortableContext>
    </DndContext>
  );
};

export default DraggableList;
