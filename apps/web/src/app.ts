import { Schema } from "effect";
import { Component, Head, Router, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { PingCounter } from "./pings/ping-counter.ts";
import { AppRoute } from "./routes.ts";
import { Server } from "./server.ts";
import { text } from "./text.ts";

const AppMessage = UiSchema.TaggedEnum({ ChangedRoute: { route: AppRoute } });

/** The root. It follows the URL and holds the one connection to the server. */
export const App = Html.component({
  message: AppMessage,
  model: Schema.Struct({ route: AppRoute }),
  name: "App",
  props: Schema.Struct({ route: AppRoute }),
})
  .make({
    head: () => [Head.title("Pingo")],
    init: ($) => ({ route: $.props.route }),
    subscriptions: ({ model }) => [
      Router.subscription(AppRoute, model.route, (route) =>
        AppMessage.ChangedRoute({ route })
      ),
    ],
    update: { ChangedRoute: (_, { route }) => ({ route }) },
    view: (h, { route }) =>
      h.main.class("mx-auto grid max-w-160 gap-6 p-6").children(
        h.h1.class("font-bold text-2xl text-fg").children("Pingo"),
        AppRoute.match(route, {
          Home: () => PingCounter(h, { key: AppRoute.printPath(route) }),
          NotFound: () => h.p(text.notFound),
        })
      ),
  })
  .pipe(Component.provide(Server.layer));
