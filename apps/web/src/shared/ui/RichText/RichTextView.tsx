import type {
  RichBlock,
  RichDoc,
  RichInline,
  RichList,
} from '@colaboradocs/review-core';
import { For, Match, Switch } from 'solid-js';
import styles from './RichTextView.module.css';

function Inline(props: { node: RichInline }) {
  const node = () => props.node;
  return (
    <Switch>
      <Match when={node().type === 'hardBreak'}>
        <br />
      </Match>
      <Match when={node().type === 'text' && node()}>
        {(text) => (
          <Marked node={text() as Extract<RichInline, { type: 'text' }>} />
        )}
      </Match>
    </Switch>
  );
}

/** Un texto con sus marcas: se dibuja con elementos de Solid, nunca con `innerHTML`. */
function Marked(props: { node: Extract<RichInline, { type: 'text' }> }) {
  const has = (type: string) =>
    props.node.marks?.some((mark) => mark.type === type) ?? false;
  const href = () => {
    const link = props.node.marks?.find((mark) => mark.type === 'link');
    return link?.type === 'link' ? link.attrs.href : undefined;
  };
  const inner = () => {
    const text = <>{props.node.text}</>;
    const italic = has('italic') ? <em>{text}</em> : text;
    return has('bold') ? <strong>{italic}</strong> : italic;
  };
  return (
    <Switch fallback={inner()}>
      <Match when={href()}>
        {(url) => (
          <a href={url()} target="_blank" rel="noopener noreferrer">
            {inner()}
          </a>
        )}
      </Match>
    </Switch>
  );
}

function ListView(props: { list: RichList }) {
  const items = () => (
    <For each={props.list.content}>
      {(item) => (
        <li>
          <For each={item.content}>
            {(child) =>
              child.type === 'paragraph' ? (
                <p>
                  <For each={child.content}>
                    {(node) => <Inline node={node} />}
                  </For>
                </p>
              ) : (
                <ListView list={child} />
              )
            }
          </For>
        </li>
      )}
    </For>
  );
  return props.list.type === 'orderedList' ? (
    <ol>{items()}</ol>
  ) : (
    <ul>{items()}</ul>
  );
}

function Block(props: { block: RichBlock }) {
  const block = props.block;
  if (block.type === 'heading') {
    const content = (
      <For each={block.content}>{(node) => <Inline node={node} />}</For>
    );
    return block.attrs.level === 3 ? <h3>{content}</h3> : <h4>{content}</h4>;
  }
  if (block.type === 'paragraph') {
    return (
      <p>
        <For each={block.content}>{(node) => <Inline node={node} />}</For>
      </p>
    );
  }
  return <ListView list={block} />;
}

/** La descripción para leer. Solo dibuja lo que `review-core` ya validó. */
export default function RichTextView(props: { doc: RichDoc }) {
  return (
    <div class={styles.view}>
      <For each={props.doc.content}>{(block) => <Block block={block} />}</For>
    </div>
  );
}
